import express from "express";

import { addFood, listFood, removeFood, updateFoodStatus, listAvailableFood, updateFoodDetails } from "../controllers/foodController.js";
import { allow, again } from "../middleware/adminAuth.js";
import upload from "../middleware/upload.js";

const foodRouter = express.Router();

foodRouter.post("/add", allow("menu.manage"), upload.single("image"), again, addFood);
foodRouter.get("/list", listFood);
foodRouter.get("/available", listAvailableFood); // For user frontend - only available items
foodRouter.post("/remove", allow("menu.manage"), removeFood);
foodRouter.post("/status", allow("menu.manage"), updateFoodStatus); // Update item status
foodRouter.post("/update", allow("menu.manage"), upload.single("image"), again, updateFoodDetails);

export default foodRouter;