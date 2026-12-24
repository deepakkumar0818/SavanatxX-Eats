import express from "express";
import adminAuth from "../middleware/adminAuth.js";
import { addMessage, countNewMessages, listMessages, setMessageStatus } from "../controllers/messageController.js";

const messageRouter = express.Router();

messageRouter.post("/add", addMessage);
messageRouter.get("/list", adminAuth, listMessages);
messageRouter.get("/count", adminAuth, countNewMessages);
messageRouter.post("/status", adminAuth, setMessageStatus);

export default messageRouter;
