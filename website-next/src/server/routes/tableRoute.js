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

import { allow } from "../middleware/adminAuth.js";

const tableRouter = express.Router();

// Admin routes
tableRouter.post("/add", allow("tables.manage"), addTable);
tableRouter.get("/list", allow("tables.view"), listTables);
tableRouter.post("/status", allow("tables.service"), updateTableStatus);
tableRouter.post("/update", allow("tables.manage"), updateTable);
tableRouter.post("/toggle", allow("tables.manage"), toggleTableActive);
tableRouter.post("/delete", allow("tables.manage"), deleteTable);

// User routes
tableRouter.get("/available", getAvailableTables);
tableRouter.get("/:tableId", getTable);

export default tableRouter;

