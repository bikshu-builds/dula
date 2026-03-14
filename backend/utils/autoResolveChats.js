import cron from "node-cron";
import Project from "../model/project.js";
import { getMetadataModel } from "../model/dynamic/metadataModel.js";
import { getMessageModel } from "../model/dynamic/messageModel.js";
import SupportUser from "../model/supportUser.js";
import Admin from "../model/Admin.js";
import { encryptMessage, encryptMessageCBC } from "../utils/messageEncryption.js";

// 15 minutes timeout
const AUTO_RESOLVE_MINUTES = 2;

export const startAutoResolveCron = (io) => {
    // Run every minute
    cron.schedule("* * * * *", async () => {
        try {
            const projects = await Project.find({});
            const now = new Date();
            const thresholdTime = new Date(now.getTime() - AUTO_RESOLVE_MINUTES * 60000);

            for (const project of projects) {
                if (!project.collections || !project.collections.metadata) continue;

                const MetadataModel = getMetadataModel(project.collections.metadata);
                const MessageModel = getMessageModel(project.collections.messages);

                // Find pending or unresolved chats where the last message is older than the threshold
                const expiredChats = await MetadataModel.find({
                    projectId: project.projectId,
                    status: { $in: ["pending", "unresolved"] },
                    "lastMessageDetails.timestamp": { $lt: thresholdTime }
                });

                for (const chat of expiredChats) {
                    try {
                        const assignedAgentId = chat.assignedTo || chat.lastMessageDetails?.activeAssigneeAtTimeOfMessage || null;

                        let resolvedUserId = null;
                        let resolvedUserName = null;

                        // ── 1. AGENT ATTRIBUTION ──
                        if (assignedAgentId) {
                            try {
                                let agent = await SupportUser.findById(assignedAgentId).select('username email').lean();
                                if (!agent) {
                                    agent = await Admin.findById(assignedAgentId).select('username email').lean();
                                }
                                if (agent) {
                                    resolvedUserId = String(agent._id);
                                    resolvedUserName = agent.username || agent.email || "Agent";
                                }
                            } catch (e) {
                                console.error("Could not find agent for auto-resolve attribution", e);
                            }
                        }

                        // ── 1b. ARCHIVE originalAssignedTo into originalAssigneeHistory ──
                        const currentOriginalId = chat.originalAssignedTo || null;
                        let currentOriginalName = null;
                        if (currentOriginalId) {
                            try {
                                let origAgent = await SupportUser.findById(currentOriginalId).select('username email').lean();
                                if (!origAgent) origAgent = await Admin.findById(currentOriginalId).select('username email').lean();
                                if (origAgent) currentOriginalName = origAgent.username || origAgent.email || null;
                            } catch (_) { }
                        }
                        const originalAssigneeEntry = currentOriginalId
                            ? [{ agentId: currentOriginalId, agentName: currentOriginalName, chatId: chat.chatId, assignedAt: new Date() }]
                            : [];

                        // ── 2. DURATION CALCULATION ──
                        let durationStr = "Auto";
                        try {
                            let lastResolvedAt = null;
                            if (chat.resolvedBy && chat.resolvedBy.length > 0) {
                                const lastEntry = chat.resolvedBy[chat.resolvedBy.length - 1];
                                if (lastEntry && lastEntry.resolvedAt) {
                                    lastResolvedAt = new Date(lastEntry.resolvedAt);
                                }
                            }

                            const query = { chatId: chat.chatId, senderType: 'student' };
                            if (lastResolvedAt) {
                                query.createdAt = { $gt: lastResolvedAt };
                            }

                            const firstMsgSinceOpen = await MessageModel.findOne(query).sort({ createdAt: 1 }).lean();

                            if (firstMsgSinceOpen && firstMsgSinceOpen.createdAt) {
                                // Calculate difference between the moment of resolution and the first message
                                const resolvedAtTimeMs = new Date().getTime(); // The time the cron job runs
                                const firstMsgTime = new Date(firstMsgSinceOpen.createdAt).getTime();

                                const diffMs = Math.max(0, resolvedAtTimeMs - firstMsgTime);
                                const totalSec = Math.floor(diffMs / 1000);
                                const hours = Math.floor(totalSec / 3600);
                                const minutes = Math.floor((totalSec % 3600) / 60);
                                const seconds = totalSec % 60;

                                if (hours > 0) durationStr = `${hours}h ${minutes}m ${seconds}s`;
                                else if (minutes > 0) durationStr = `${minutes}m ${seconds}s`;
                                else durationStr = `${seconds}s`;
                            }
                        } catch (err) {
                            console.error("Error calculating auto-resolve duration:", err);
                        }

                        // Create resolution record
                        const resolvedAtTime = new Date();
                        const resolveRecord = {
                            userId: resolvedUserId,
                            username: resolvedUserName,
                            chatId: chat.chatId,
                            resolvedAt: resolvedAtTime,
                            durationString: durationStr
                        };

                        // End the active Help Cycle if it exists
                        const lastHelpCycle = chat.helpCycles && chat.helpCycles.length > 0
                            ? chat.helpCycles[chat.helpCycles.length - 1]
                            : null;

                        if (lastHelpCycle && !lastHelpCycle.resolvedAt) {
                            lastHelpCycle.resolvedAt = resolvedAtTime;
                            lastHelpCycle.resolvedBy = resolvedUserId;
                        }

                        // ── 3. UPDATE METADATA ──
                        const setPayload = {
                            status: "resolved",
                            assignedTo: null,           // ← clear so UI shows fresh chat
                            originalAssignedTo: null,   // ← clear so UI shows fresh chat
                            assistants: [],             // ← clear so UI shows fresh chat
                            pendingRatingCount: (chat.pendingRatingCount || 0) + 1,
                            "lastMessageDetails": null
                        };

                        const updateQuery = {
                            $set: setPayload,
                            $push: {
                                resolvedBy: resolveRecord
                            }
                        };

                        if (originalAssigneeEntry.length > 0) {
                            updateQuery.$push.originalAssigneeHistory = originalAssigneeEntry;
                        }

                        // Archiving assistants logic
                        if (chat.assistants && chat.assistants.length > 0) {
                            updateQuery.$push.assistantHistory = { $each: chat.assistants };
                        }

                        await MetadataModel.updateOne(
                            { _id: chat._id },
                            updateQuery
                        );

                        // ── 4. INSERT "RESOLVED CONVERSATION" SYSTEM MESSAGE ──
                        const resolvedMsg = await MessageModel.create({
                            projectId: project.projectId,
                            chatId: chat.chatId,
                            senderType: 'system',
                            senderId: null,
                            messageType: 'text',
                            message: 'Resolved conversation', // Standard text for dashboards
                            status: 'sent',
                            showRating: true,
                            createdAt: resolvedAtTime
                        });

                        // ── 5. BROADCAST SOCKET EVENTS ──
                        if (io) {
                            // Status change to Dashboard
                            const statusChangePayload = {
                                chatId: chat.chatId,
                                projectId: project.projectId,
                                status: "resolved",
                                autoResolved: true,
                                // Explicitly include cleared fields for immediate UI reset
                                assignedTo: null,
                                originalAssignedTo: null,
                                assistants: []
                            };
                            const statusChangeToken = encryptMessage(JSON.stringify(statusChangePayload));
                            io.to(`project_${project.projectId}`).emit("chat_status_changed", { token: statusChangeToken });

                            // Standard message to Dashboard
                            const baseMsgObj = { ...resolvedMsg.toObject(), _id: String(resolvedMsg._id) };
                            const supportMsgToken = encryptMessage(JSON.stringify(baseMsgObj));
                            io.to(`project_${project.projectId}`).emit('new_message', { token: supportMsgToken });

                            // ── 6. VIRTUAL RATING MESSAGE TO WIDGET (Student) ──
                            const widgetText = durationStr
                                ? `Your chat is resolved in ${durationStr}`
                                : `Your chat is resolved.`;

                            const deterministicResolvedTime = resolvedAtTime.getTime();

                            const widgetMsgObj = {
                                ...baseMsgObj,
                                _id: `virtual_resolved_${chat.chatId}_${deterministicResolvedTime}`,
                                message: widgetText,
                                showRating: true // Triggers the stars UI
                            };
                            const widgetMsgToken = encryptMessageCBC(JSON.stringify(widgetMsgObj));

                            // Send to the student directly
                            const roomName = `${project.projectId}_${chat.chatId}`;
                            const sockets = await io.in(roomName).fetchSockets();
                            sockets.forEach(s => {
                                if (s.user?.role === 'student') {
                                    s.emit('new_message', { token: widgetMsgToken });
                                }
                            });

                            // Also send the status change to the room
                            io.to(roomName).emit("chat_status_changed", { token: statusChangeToken });
                        }

                    } catch (chatErr) {
                        console.error(`Error auto-resolving chat ${chat.chatId}:`, chatErr);
                    }
                }
            }
        } catch (error) {
            console.error("Error in auto-resolve cron job:", error);
        }
    });

    console.log("Auto-resolve cron job scheduled (runs every minute).");
};
