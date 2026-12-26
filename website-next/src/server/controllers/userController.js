import { isDuplicate } from "../config/db.js";
import { customers } from "../db/tables.js";
import { forgetCustomerDevice, saveCustomerDevice } from "../erp/push.ts";
import { getLoyalty } from "../services/pricing.js";
import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import validator from "validator";
import { getJwtSecret } from "../config/jwtSecret.js";

const createToken = (_id) => {
  return jwt.sign({ _id: String(_id) }, getJwtSecret());
};

const registerUser = async (req, res) => {
  const name = String(req.body.name ?? "").trim();
  const email = String(req.body.email ?? "").trim().toLowerCase();
  const password = String(req.body.password ?? "");
  try {
    if (!name || !email || !password) {
      return res.json({ success: false, message: "All fields are required" });
    }
    if (!validator.isEmail(email)) {
      return res.json({ success: false, message: "Email is not valid" });
    }
    if (password.length < 8) {
      return res.json({
        success: false,
        message: "Password must be at least 8 characters",
      });
    }

    const exists = await customers.findOne({ email });
    if (exists) {
      return res.json({ success: false, message: "User already exists" });
    }

    // Hash the password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Create and save new user
    const user = await customers.create({ name, email, password: hashedPassword });
    const token = createToken(user._id);

    res.json({ success: true, token });

  } catch (error) {
    if (isDuplicate(error)) return res.json({ success: false, message: "User already exists" });
    console.log(error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

const loginUser = async (req, res) => {

    try {
        const email = String(req.body.email ?? "").trim().toLowerCase();
        const password = String(req.body.password ?? "");

        const user = await customers.findOne({ email }, { withHidden: true });
        // Guests added by staff have no password, so they cannot sign in
        if (!user?.password) {
          return res.json({ success: false, message: "User does not exist" });
        }
    
        const isMatch = await bcrypt.compare(password, user.password);
    
        if (!isMatch) { 
          return res.json({ success: false, message: "Invalid credentials" });
        }
    
        const token = createToken(user._id);
        res.json({ success: true, token });
        
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: "Something went wrong" });
    }

   
};

// Get user profile
const getUserProfile = async (req, res) => {
    try {
        const userId = req.userId || req.body.userId;
        const user = await customers.findById(userId);
        
        if (!user) {
            return res.json({ success: false, message: "User not found" });
        }
        
        res.json({ 
            success: true, 
            data: {
                _id: user._id,
                name: user.name,
                email: user.email,
                birthday: user.birthday
            }
        });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: "Error fetching profile" });
    }
};

// Change name, and set the birthday once (it unlocks a birthday coupon)
const updateUserProfile = async (req, res) => {
    try {
        const user = await customers.findById(req.userId);
        if (!user) return res.json({ success: false, message: "User not found" });
        const name = String(req.body.name ?? "").trim().slice(0, 100);
        if (!name) return res.json({ success: false, message: "Please enter your name" });

        const changes = { name };
        const birthday = String(req.body.birthday || "");
        if (birthday && !user.birthday) {
            const time = Date.parse(birthday);
            if (!/^\d{4}-\d{2}-\d{2}$/.test(birthday) || Number.isNaN(time) || time > Date.now() || birthday < "1900") {
                return res.json({ success: false, message: "Please check your birthday" });
            }
            changes.birthday = birthday;
        }
        const saved = await customers.updateById(user._id, changes);
        res.json({
            success: true,
            data: { _id: saved._id, name: saved.name, email: saved.email, birthday: saved.birthday }
        });
    } catch (error) {
        console.error("Saving profile:", error);
        res.json({ success: false, message: "Could not save. Please try again." });
    }
};

/** Switches notifications about the customer's own orders on or off for one phone. */
const device = (work) => async (req, res) => {
    const token = String(req.body.token ?? "");
    if (!/^Expo(nent)?PushToken\[[\w-]{10,200}\]$/.test(token)) return res.json({ success: false, message: "This phone cannot be used for notifications." });
    try {
        res.json({ success: true, ...(await work(token, req.userId)) });
    } catch (error) {
        console.error("Saving a phone:", error.message);
        res.json({ success: false, message: "Could not save. Please try again." });
    }
};
const addDevice = device(saveCustomerDevice);
const removeDevice = device(async (token, userId) => { await forgetCustomerDevice(token, userId); });

const getUserLoyalty = async (req, res) => {
    try {
        res.json({ success: true, loyalty: await getLoyalty(req.userId) });
    } catch (error) {
        console.error("Loading points:", error);
        res.json({ success: false, message: "Could not load your points." });
    }
};

export { registerUser, loginUser, getUserProfile, updateUserProfile, getUserLoyalty, addDevice, removeDevice };
