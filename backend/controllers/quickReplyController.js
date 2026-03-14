import QuickReply from "../model/QuickReply.js";

// Helper to determine the effective user id and field
const getEffectiveUser = (req, paramsId) => {
    // If it's an admin
    if (req.admin && req.admin.adminId) {
        return {
            id: req.admin.adminId,
            field: 'adminId',
            isAdmin: true
        };
    }
    // If it's a support user
    if (req.supportUser && req.supportUser.id) {
        return {
            id: req.supportUser.id,
            field: 'supportUserId',
            isAdmin: false
        };
    }
    return null; // Should not happen with auth middleware
};

// @desc    Get all quick replies for a user (admin or support)
// @route   GET /api/quick-replies/:userId
export const getQuickReplies = async (req, res) => {
    try {
        const { userId } = req.params;
        const user = getEffectiveUser(req);
        
        if (!user) {
            return res.status(401).json({ message: "Not authorized" });
        }

        // Ownership check: users can only access their own quick replies
        if (user.id.toString() !== userId) {
            return res.status(403).json({ message: "Access denied: you can only view your own quick replies" });
        }

        const replies = await QuickReply.find({ [user.field]: user.id }).sort({ createdAt: -1 });
        res.json(replies);
    } catch (error) {
        res.status(500).json({ message: "Server Error" });
    }
};

// @desc    Create a new quick reply
// @route   POST /api/quick-replies
export const createQuickReply = async (req, res) => {
    try {
        const { title, message } = req.body;
        const user = getEffectiveUser(req);

        if (!user) {
            return res.status(401).json({ message: "Not authorized" });
        }

        if (!title || !message) {
            return res.status(400).json({ message: "Title and message are required" });
        }

        // Check if title already exists for this user
        const existingReply = await QuickReply.findOne({ [user.field]: user.id, title });
        if (existingReply) {
            return res.status(400).json({ message: "Title already exists" });
        }

        const newReply = await QuickReply.create({
            [user.field]: user.id,
            title,
            message,
        });

        res.status(201).json(newReply);
    } catch (error) {
        res.status(500).json({ message: "Server Error" });
    }
};

// @desc    Update a quick reply
// @route   PUT /api/quick-replies/:id
export const updateQuickReply = async (req, res) => {
    try {
        const { title, message } = req.body;
        const user = getEffectiveUser(req);

        if (!user) {
            return res.status(401).json({ message: "Not authorized" });
        }

        const reply = await QuickReply.findById(req.params.id);

        if (!reply) {
            return res.status(404).json({ message: "Reply not found" });
        }

        // Ownership check: user can only update their own quick replies
        const replyOwnerId = user.isAdmin ? reply.adminId : reply.supportUserId;
        if (!replyOwnerId || replyOwnerId.toString() !== user.id.toString()) {
            return res.status(403).json({ message: "Access denied: you can only update your own quick replies" });
        }

        if (title) reply.title = title;
        if (message) reply.message = message;

        await reply.save();
        res.json(reply);
    } catch (error) {
        res.status(500).json({ message: "Server Error" });
    }
};

// @desc    Delete a quick reply
// @route   DELETE /api/quick-replies/:id
export const deleteQuickReply = async (req, res) => {
    try {
        const user = getEffectiveUser(req);

        if (!user) {
            return res.status(401).json({ message: "Not authorized" });
        }

        const reply = await QuickReply.findById(req.params.id);

        if (!reply) {
            return res.status(404).json({ message: "Reply not found" });
        }

        // Ownership check: user can only delete their own quick replies
        const replyOwnerId = user.isAdmin ? reply.adminId : reply.supportUserId;
        if (!replyOwnerId || replyOwnerId.toString() !== user.id.toString()) {
            return res.status(403).json({ message: "Access denied: you can only delete your own quick replies" });
        }

        await reply.deleteOne();
        res.json({ message: "Quick reply removed" });
    } catch (error) {
        res.status(500).json({ message: "Server Error" });
    }
};
