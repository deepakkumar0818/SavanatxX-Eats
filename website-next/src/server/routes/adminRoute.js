import express from "express";
import { adminLogin } from "../controllers/adminController.js";
import { search } from "../controllers/searchController.js";
import adminAuth from "../middleware/adminAuth.js";

const adminRouter = express.Router();

adminRouter.post("/login", adminLogin);
adminRouter.get("/search", adminAuth, search);

export default adminRouter;
