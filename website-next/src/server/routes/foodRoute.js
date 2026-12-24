import express from "express";

import { addFood, listFood, removeFood, updateFoodStatus, listAvailableFood, updateFoodDetails } from "../controllers/foodController.js";
import adminAuth from "../middleware/adminAuth.js";
import upload from "../middleware/upload.js";

const foodRouter = express.Router();

foodRouter.post("/add", adminAuth, upload.single("image"), addFood);
foodRouter.get("/list", listFood);
foodRouter.get("/available", listAvailableFood); // For user frontend - only available items
foodRouter.post("/remove", adminAuth, removeFood);
foodRouter.post("/status", adminAuth, updateFoodStatus); // Update item status
foodRouter.post("/update", adminAuth, upload.single("image"), updateFoodDetails);

export default foodRouter;