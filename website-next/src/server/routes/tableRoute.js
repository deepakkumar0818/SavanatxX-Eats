import express from "express";
import {
    addTable,
    listTables,
    getAvailableTables,
    updateTableStatus,
    updateTable,
    toggleTableActive,
    deleteTable,
    getTable
} from "../controllers/tableController.js";

import adminAuth from "../middleware/adminAuth.js";

const tableRouter = express.Router();

// Admin routes
tableRouter.post("/add", adminAuth, addTable);
tableRouter.get("/list", adminAuth, listTables);
tableRouter.post("/status", adminAuth, updateTableStatus);
tableRouter.post("/update", adminAuth, updateTable);
tableRouter.post("/toggle", adminAuth, toggleTableActive);
tableRouter.post("/delete", adminAuth, deleteTable);

// User routes
tableRouter.get("/available", getAvailableTables);
tableRouter.get("/:tableId", getTable);

export default tableRouter;

