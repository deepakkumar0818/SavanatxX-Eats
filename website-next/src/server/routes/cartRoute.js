import express from "express";

import { addToCart, deleteFromCart, getCart, mergeCart, removeFromCart } from "../controllers/cartController.js";
import authMiddleware from "../middleware/auth.js";





const cartRouter = express.Router();

cartRouter.post("/add", authMiddleware ,addToCart);
cartRouter.get("/list", authMiddleware, getCart);
cartRouter.post("/remove",authMiddleware, removeFromCart);
cartRouter.post("/delete", authMiddleware, deleteFromCart);
cartRouter.post("/merge", authMiddleware, mergeCart);

export default cartRouter;
