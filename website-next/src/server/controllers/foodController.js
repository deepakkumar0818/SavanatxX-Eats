import fs from "fs";
import path from "path";
import { foods } from "../db/tables.js";
import { v2 as cloudinary } from "cloudinary";
import { z } from "zod";
import { onWebsite, publicDish } from "../services/menu.js";
import { cleanCategory } from "../../utils/category.js";

const SPICE_LEVELS = ['', 'none', 'mild', 'medium', 'hot'];

const optionGroup = z.object({
    name: z.string().trim().min(1).max(40), required: z.boolean(), max: z.coerce.number().int().min(1).max(10),
    choices: z.array(z.object({ name: z.string().trim().min(1).max(40), price: z.coerce.number().min(0).max(100000) })).min(1).max(30),
});
const differ = (list) => new Set(list.map((x) => x.name.toLowerCase())).size === list.length;
/** Sizes and extras: [{ name: "Size", required: true, max: 1, choices: [{ name: "Half", price: 0 }] }] */
function readOptions(sent) {
    const { success, data } = z.array(optionGroup).max(10).safeParse(typeof sent === "string" ? JSON.parse(sent) : sent);
    if (!success) throw new Error("Please check the sizes and extras. Every choice needs a name and a price.");
    if (!differ(data) || !data.every((group) => differ(group.choices))) throw new Error("Two sizes or extras have the same name.");
    return data;
}

/** Read the dish details used by the QR menu. Only fields that were sent are returned. */
const FOOD_STATUSES = ['available', 'unavailable', 'out_of_stock'];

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
    if (body.isVeg !== undefined) {
        if (!["true", "false"].includes(String(body.isVeg))) throw new Error("Please choose veg or non-veg");
        details.isVeg = String(body.isVeg) === "true";
    }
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
    if (body.taxRate !== undefined) {
        const rate = body.taxRate === "" ? null : Number(body.taxRate);
        if (rate !== null && !(rate >= 0 && rate <= 100)) throw new Error("GST must be between 0 and 100%");
        details.taxRate = rate;
    }
    if (body.stationId !== undefined) details.stationId = body.stationId || null;
    if (body.branchId !== undefined) details.branchId = body.branchId || null;
    if (body.options !== undefined) details.options = readOptions(body.options);
    return details;
}

// Update a dish: anything that is sent, and a new photo if there is one
const updateFoodDetails = async (req, res) => {
    try {
        const details = readDishDetails(req.body);
        if (req.body.name !== undefined) details.name = String(req.body.name).trim();
        if (req.body.price !== undefined) details.price = Number(req.body.price);
        if (req.body.description !== undefined) details.description = String(req.body.description).trim();
        if (req.body.category !== undefined) details.category = cleanCategory(req.body.category);
        if (details.name === "" || req.body.price === "" || ("price" in details && !(details.price >= 0))) {
            return res.json({ success: false, message: "Please check the name and price" });
        }
        if (details.description === "" || details.category === "") {
            return res.json({ success: false, message: "Please fill in the description and category" });
        }
        const food = await foods.findById(req.body.id);
        if (!food) return res.json({ success: false, message: "Food item not found" });

        // Restocking puts a sold-out dish back on the menu; zero takes it off
        if (details.stock === 0) details.status = "out_of_stock";
        else if (details.stock !== undefined && food.stock === 0 && food.status === "out_of_stock") details.status = "available";

        if (req.file) details.image = await savePhoto(req.file);

        const updated = await foods.updateById(food._id, details);
        res.json({ success: true, message: "Dish updated", data: updated });
    } catch (error) {
        res.json({ success: false, message: error.message });
    }
};

/** Saves a dish photo (Cloudinary if enabled and working; otherwise the local uploads folder) and returns its address. */
export async function savePhoto(imageFile) {
    const localUrl = `/api/uploads/images/${path.basename(imageFile.path)}`;
    const useLocalOnly = process.env.USE_LOCAL_IMAGE_UPLOAD === "true";
    const hasCloud = ["CLOUDINARY_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_SECRET_KEY"]
        .every((name) => process.env[name]?.trim());

    if (!useLocalOnly && hasCloud) {
        try {
            const saved = await cloudinary.uploader.upload(imageFile.path, { resource_type: "image" });
            fs.rmSync(imageFile.path, { force: true });
            return saved.secure_url || saved.url;
        } catch (err) {
            console.warn("Cloudinary upload failed (account disabled, wrong keys, or network):", err.message || err);
        }
    }
    // Vercel deletes its temporary files, so a photo kept there would soon disappear from the menu
    if (process.env.VERCEL) {
        fs.rmSync(imageFile.path, { force: true });
        throw new Error("The photo could not be saved. Check the Cloudinary keys in the Vercel settings.");
    }
    return localUrl;
}

// Add food item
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

        if (!["true", "false"].includes(String(req.body.isVeg))) {
            return res.json({ success: false, message: "Please choose veg or non-veg" });
        }

        const imageUrl = await savePhoto(imageFile);
        await foods.create({
            name,
            description,
            price,
            image: imageUrl,
            category: cleanCategory(category),
            ...(FOOD_STATUSES.includes(req.body.status) && { status: req.body.status }),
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
        // The website shows the main branch; the staff screens ask for everything
        const dishes = (await foods.find({}, { orderBy: "created_at, id" })).filter((dish) => req.query.all || onWebsite(dish));

        res.json({ success: true, data: dishes.map(publicDish) });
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

        if (!FOOD_STATUSES.includes(status)) {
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
        const dishes = (await foods.find({ status: 'available' }, { orderBy: "created_at, id" })).filter(onWebsite);
        res.json({ success: true, data: dishes.map(publicDish) });
    } catch (error) {
        console.error(error);
        res.json({ success: false, message: error.message });
    }
}

export { updateFoodDetails, addFood, listFood, removeFood, updateFoodStatus, listAvailableFood };
