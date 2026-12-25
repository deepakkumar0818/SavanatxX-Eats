import express from "express";
import { allow } from "../middleware/adminAuth.js";
import { addMessage, countNewMessages, listMessages, setMessageStatus } from "../controllers/messageController.js";

const messageRouter = express.Router();

messageRouter.post("/add", addMessage);
messageRouter.get("/list", allow("messages.view"), listMessages);
messageRouter.get("/count", allow(), countNewMessages);
messageRouter.post("/status", allow("messages.view"), setMessageStatus);

export default messageRouter;
