import express from "express";
import { getAdminProfile, loginAdmin, unlockAdminAccount } from "../controllers/adminController.js";
import { authAdmin } from "../middleware/authAdmin.js";

const router = express.Router();

router.post("/login", loginAdmin);
router.get("/profile", authAdmin, getAdminProfile);
router.post("/unlock", authAdmin, unlockAdminAccount); // MED-05: manual lockout clear

export default router;
