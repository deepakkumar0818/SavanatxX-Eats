import express from "express";
import "./config/loadEnv.js";
import connectCloudinary from "./config/cloudinary.js";
import { uploadsDir } from "./middleware/upload.js";
import adminRouter from "./routes/adminRoute.js";
import bookingRouter from "./routes/bookingRoute.js";
import cartRouter from "./routes/cartRoute.js";
import dineRouter from "./routes/dineRoute.js";
import foodRouter from "./routes/foodRoute.js";
import messageRouter from "./routes/messageRoute.js";
import orderRouter from "./routes/orderRoute.js";
import tableRouter from "./routes/tableRoute.js";
import userRouter from "./routes/userRoute.js";
import erpRouter from "./erp/router.ts";

connectCloudinary();

/** Every /api address. Next.js passes the requests on from pages/api/[...path].js. */
const app = express();
// Vercel passes the visitor's address on in a header that visitors cannot fake
if (process.env.VERCEL) app.set("trust proxy", true);
// Webhook signatures are computed over the exact bytes received
app.use(express.json({ verify: (req, _res, buf) => { req.rawBody = buf; } }));

app.use("/api/uploads", express.static(uploadsDir));
app.use("/api/food", foodRouter);
app.use("/api/user", userRouter);
app.use("/api/cart", cartRouter);
app.use("/api/order", orderRouter);
app.use("/api/booking", bookingRouter);
app.use("/api/table", tableRouter);
app.use("/api/admin", adminRouter);
app.use("/api/dine", dineRouter);
app.use("/api/message", messageRouter);
app.use("/api/erp", erpRouter);

export default app;
