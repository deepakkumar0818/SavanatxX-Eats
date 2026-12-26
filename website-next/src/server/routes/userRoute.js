import express from "express";
import { addDevice, removeDevice, registerUser, loginUser, getUserProfile, updateUserProfile, getUserLoyalty } from "../controllers/userController.js";
import authMiddleware from "../middleware/auth.js";
import { limit } from "../utils/rateLimit.js";

const userRouter = express.Router();

userRouter.post("/register", limit(30, 15), registerUser);
userRouter.post("/login", limit(60, 15), loginUser);
userRouter.get("/profile", authMiddleware, getUserProfile);
userRouter.post("/profile", authMiddleware, updateUserProfile);
userRouter.get("/loyalty", authMiddleware, getUserLoyalty);
userRouter.post("/device", authMiddleware, addDevice);
userRouter.post("/device/remove", authMiddleware, removeDevice);

export default userRouter;
