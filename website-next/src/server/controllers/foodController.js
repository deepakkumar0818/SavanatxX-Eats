import fs from "fs";
import path from "path";
import { foods } from "../db/tables.js";
import { v2 as cloudinary } from "cloudinary";

const SPICE_LEVELS = ['', 'none', 'mild', 'medium', 'hot'];

/** Read the dish details used by the QR menu. Only fields that were sent are returned. */
function readDishDetails(body) {
    const details = {};
    if (body.spice !== undefined) {
        if (!SPICE_LEVELS.includes(body.spice)) throw new Error("Invalid spice level");
        details.spice = body.spice;
    }
    if (body.allergens !== undefined) {
        const list = Array.isArray(body.allergens) ? body.allergens : String(body.allergens).split(",");
        details.allergens = [...new Set(list.map((a) => String(a).trim()).filter(Boolean))].slice(0, 15);
    }
    if (body.isVeg !== undefined) details.isVeg = String(body.isVeg) === "true";
    if (body.prepMins !== undefined) {
        const minutes = Number(body.prepMins);
        if (!Number.isInteger(minutes) || minutes < 1 || minutes > 180) throw new Error("Preparation time must be 1 to 180 minutes");
        details.prepMins = minutes;
    }
    if (body.stock !== undefined) {
        const blank = body.stock === null || body.stock === "";
        const stock = blank ? null : Number(body.stock);
        if (!blank && (!Number.isInteger(stock) || stock < 0)) throw new Error("Stock must be a whole number");
        details.stock = stock;
    }
    return details;
}

// Update a dish's name, price and QR menu details
const updateFoodDetails = async (req, res) => {
    try {
        const details = readDishDetails(req.body);
        if (req.body.name !== undefined) details.name = String(req.body.name).trim();
        if (req.body.price !== undefined) details.price = Number(req.body.price);
        if (details.name === "" || ("price" in details && !(details.price >= 0))) {
            return res.json({ success: false, message: "Please check the name and price" });
        }
        const food = await foods.findById(req.body.id);
        if (!food) return res.json({ success: false, message: "Food item not found" });

        // Restocking puts a sold-out dish back on the menu; zero takes it off
        if (details.stock === 0) details.status = "out_of_stock";
        else if (details.stock !== undefined && food.stock === 0 && food.status === "out_of_stock") details.status = "available";

        const updated = await foods.updateById(food._id, details);
        res.json({ success: true, message: "Dish updated", data: updated });
    } catch (error) {
        res.json({ success: false, message: error.message });
    }
};

// Add food item (Cloudinary if enabled & working; otherwise the local uploads folder)
const addFood = async (req, res) => {
    try {
        const { name, description, price, category } = req.body;
        const imageFile = req.file;
        if (!imageFile?.path) {
            return res.json({ success: false, message: "Image file required" });
        }
        if (![name, description, category].every((value) => String(value ?? "").trim()) || !(Number(price) >= 0) || price === "") {
            return res.json({ success: false, message: "Please fill in the name, description, category and price" });
        }

        const localName = path.basename(imageFile.path);
        const localUrl = `/api/uploads/images/${localName}`;

        let imageUrl = localUrl;
        const useLocalOnly = process.env.USE_LOCAL_IMAGE_UPLOAD === "true";
        const hasCloud =
            Boolean(process.env.CLOUDINARY_NAME?.trim()) &&
            Boolean(process.env.CLOUDINARY_API_KEY?.trim()) &&
            Boolean(process.env.CLOUDINARY_SECRET_KEY?.trim());

        if (!useLocalOnly && hasCloud) {
            try {
                const imageUpload = await cloudinary.uploader.upload(imageFile.path, {
                    resource_type: "image",
                });
                imageUrl = imageUpload.secure_url || imageUpload.url;
                try {
                    fs.unlinkSync(imageFile.path);
                } catch (_) {
                    /* ignore */
                }
            } catch (err) {
                console.warn(
                    "Cloudinary upload failed (account disabled, wrong keys, or network) — using local file:",
                    err.message || err
                );
                imageUrl = localUrl;
            }
        }

        // Vercel deletes its temporary files, so a photo kept there would soon disappear from the menu
        if (process.env.VERCEL && imageUrl === localUrl) {
            fs.rmSync(imageFile.path, { force: true });
            return res.json({ success: false, message: "The photo could not be saved. Check the Cloudinary keys in the Vercel settings." });
        }

        await foods.create({
            name,
            description,
            price,
            image: imageUrl,
            category,
            ...readDishDetails(req.body),
        });
        res.json({ success: true, message: "Food added successfully" });
    } catch (error) {
        console.error(error);
        res.json({ success: false, message: error.message });
    }
};
  //All Food List
const listFood = async (req, res) => {
    try {
        const dishes = await foods.find({}, { orderBy: "created_at, id" });

        res.json({ success: true, data: dishes });
        console.log(`Food list served: ${dishes.length} item(s)`);

    } catch (error) {
        console.error(error);
        res.json({ success: false, message: error.message });
    }

}


const removeFood = async (req, res) => {
    try {
        await foods.removeById(req.body.id);
        res.json({ success: true, message: "Food removed successfully" });
        
    } catch (error) {
        console.error(error);
        res.json({ success: false, message: error.message });
    }
}

// Update food status (available, unavailable, out_of_stock)
const updateFoodStatus = async (req, res) => {
    try {
        const { id, status } = req.body;
        
        if (!id || !status) {
            return res.json({ success: false, message: "ID and status are required" });
        }

        const validStatuses = ['available', 'unavailable', 'out_of_stock'];
        if (!validStatuses.includes(status)) {
            return res.json({ success: false, message: "Invalid status" });
        }

        if (status === 'available' && (await foods.findById(id))?.stock === 0) {
            return res.json({ success: false, message: "Stock is 0. Edit the dish and set the stock first." });
        }

        const food = await foods.updateById(id, { status });

        if (!food) {
            return res.json({ success: false, message: "Food item not found" });
        }

        console.log(`Food "${food.name}" status updated to: ${status}`);
        res.json({ success: true, message: "Status updated successfully", data: food });
        
    } catch (error) {
        console.error(error);
        res.json({ success: false, message: error.message });
    }
}

// Get available food only (for user frontend)
const listAvailableFood = async (req, res) => {
    try {
        const dishes = await foods.find({ status: 'available' }, { orderBy: "created_at, id" });
        res.json({ success: true, data: dishes });
    } catch (error) {
        console.error(error);
        res.json({ success: false, message: error.message });
    }
}

export { updateFoodDetails, addFood, listFood, removeFood, updateFoodStatus, listAvailableFood };
