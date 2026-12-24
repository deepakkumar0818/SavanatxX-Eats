/**
 * Dummy data for admin: tables, food, demo user, orders, bookings.
 *
 *   npm run seed:admin          — only fills tables that are empty
 *   npm run seed:admin -- --force — clears orders, bookings, foods, tables + demo user, then seeds all
 */
import "../config/loadEnv.js";
import bcrypt from "bcrypt";
import { closeDB } from "../config/db.js";
import { bookings as bookingTable, customers, diningTables, foods as dishes, orders as orderTable } from "../db/tables.js";

const createAll = async (table, rows) => {
  for (const row of rows) await table.create(row);
};

const force = process.argv.includes("--force");

const U = (id) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=800&q=80`;

const DEMO_CUSTOMER_EMAIL = "demo.customer@foodspot.local";
const DEMO_CUSTOMER_PASSWORD = "Demo@12345";
const DEMO_CUSTOMER_NAME = "Demo Customer";

const PHOTOS = [
  "photo-1546069901-ba9599a7e63c",
  "photo-1565299624946-b28f40a0ae38",
  "photo-1555939594-58d7cb561ad1",
  "photo-1621996346565-e3dbc646d9a9",
  "photo-1585032226651-759b368d7246",
  "photo-1578985545062-69928b1d9587",
  "photo-1528735602780-2552fd46c7af",
  "photo-1512621776951-a57141f2eefd",
];

const TEMPLATES = {
  Salad: [
    ["Garden Bowl", "Mixed greens, tomato, cucumber, lemon dressing.", 189],
    ["Caesar Salad", "Romaine, parmesan, croutons.", 219],
    ["Greek Salad", "Feta, olives, peppers.", 209],
  ],
  Rolls: [
    ["Veg Spring Rolls", "Crispy cabbage & carrot.", 149],
    ["Paneer Kathi", "Mint chutney, onion.", 179],
    ["Corn Cheese Roll", "Sweet corn, mild spice.", 169],
  ],
  Desserts: [
    ["Chocolate Lava", "Molten center, rich cocoa.", 159],
    ["Mango Cheesecake", "Biscuit base, mango coulis.", 189],
    ["Gulab Jamun (2)", "Rose syrup.", 99],
  ],
  Sandwich: [
    ["Veg Club", "Triple layer, fries side.", 229],
    ["Paneer Tikka Sandwich", "Grilled paneer.", 249],
    ["Grilled Cheese", "Masala veggies.", 199],
  ],
  Cake: [
    ["Black Forest", "Cherries, cream.", 139],
    ["Red Velvet", "Cream cheese frosting.", 129],
    ["Truffle Slice", "Ganache.", 149],
  ],
  "Pure Veg": [
    ["Dal Makhani Meal", "Jeera rice.", 259],
    ["Paneer Butter Masala", "2 naan, raita.", 319],
    ["Veg Thali", "Full thali.", 289],
  ],
  Pasta: [
    ["Pink Sauce Penne", "Tomato cream.", 269],
    ["Aglio e Olio", "Garlic, chili.", 239],
    ["Mac & Cheese", "Baked top.", 279],
  ],
  Noodles: [
    ["Hakka Noodles", "Wok veg.", 219],
    ["Schezwan Noodles", "Spicy.", 229],
    ["Pad Thai Style", "Peanuts, lime.", 259],
  ],
};

// Sample values for the QR menu. Real allergen info must come from the kitchen.
const DEMO_DETAILS = {
  Salad: { spice: "none", prepMins: 8, allergens: ["Dairy"] },
  Rolls: { spice: "medium", prepMins: 12, allergens: ["Gluten"] },
  Desserts: { spice: "none", prepMins: 6, allergens: ["Dairy", "Gluten"] },
  Sandwich: { spice: "mild", prepMins: 10, allergens: ["Gluten", "Dairy"] },
  Cake: { spice: "none", prepMins: 5, allergens: ["Gluten", "Dairy", "Eggs"] },
  "Pure Veg": { spice: "medium", prepMins: 20, allergens: ["Dairy"] },
  Pasta: { spice: "mild", prepMins: 18, allergens: ["Gluten", "Dairy"] },
  Noodles: { spice: "hot", prepMins: 15, allergens: ["Gluten", "Soy", "Nuts"] },
};

function buildFoods() {
  const list = [];
  let i = 0;
  for (const category of Object.keys(TEMPLATES)) {
    for (const [name, description, price] of TEMPLATES[category]) {
      list.push({
        name,
        description,
        price,
        category,
        image: U(PHOTOS[i % PHOTOS.length]),
        rating: Math.round((4.2 + (i % 8) * 0.1) * 10) / 10,
        reviews: 30 + i * 11,
        deliveryTime: "25-30 min",
        isVeg: true,
        isBestseller: i % 4 === 1,
        markedNew: i % 7 === 0,
        offer: i % 5 === 0 ? "10% OFF" : "",
        status: "available",
        ...DEMO_DETAILS[category],
        stock: i % 6 === 0 ? 4 : 30,
      });
      i++;
    }
  }
  return list;
}

const TABLES = [
  { tableNumber: "1", tableName: "Window A", capacity: 2, location: "indoor", status: "available", features: ["Window"], description: "Cozy two-seater." },
  { tableNumber: "2", tableName: "Window B", capacity: 2, location: "indoor", status: "available", features: ["Window"], description: "" },
  { tableNumber: "3", tableName: "Family 3", capacity: 4, location: "indoor", status: "occupied", features: [], description: "Center hall." },
  { tableNumber: "4", tableName: "Family 4", capacity: 4, location: "indoor", status: "reserved", features: [], description: "" },
  { tableNumber: "5", tableName: "Party 5", capacity: 6, location: "indoor", status: "available", features: ["Birthday"], description: "Large group." },
  { tableNumber: "6", tableName: "Party 6", capacity: 8, location: "indoor", status: "available", features: [], description: "" },
  { tableNumber: "7", tableName: "Patio 7", capacity: 4, location: "outdoor", status: "maintenance", features: ["Outdoor"], description: "Temporarily closed." },
  { tableNumber: "8", tableName: "Rooftop 8", capacity: 4, location: "rooftop", status: "available", features: ["View"], description: "" },
];

async function run() {
  if (force) {
    await orderTable.remove({});
    await bookingTable.remove({});
    await dishes.remove({});
    await diningTables.remove({});
    await customers.remove({ email: DEMO_CUSTOMER_EMAIL });
    console.log("Cleared: orders, bookings, foods, tables, demo customer.");
  }

  if ((await diningTables.count()) === 0) {
    await createAll(diningTables, 
      TABLES.map((t) => ({
        ...t,
        isActive: true,
        minBookingHours: 1,
        pricePerHour: 0,
        image: "",
      }))
    );
    console.log(`Tables: inserted ${TABLES.length}.`);
  } else {
    console.log(`Tables: already ${await diningTables.count()} — skipped.`);
  }

  if ((await dishes.count()) === 0) {
    const foods = buildFoods();
    await createAll(dishes, foods);
    console.log(`Food: inserted ${foods.length} items.`);
  } else {
    console.log(`Food: already ${await dishes.count()} — skipped.`);
  }

  let demoUser = await customers.findOne({ email: DEMO_CUSTOMER_EMAIL });
  if (!demoUser) {
    const salt = await bcrypt.genSalt(10);
    const hashed = await bcrypt.hash(DEMO_CUSTOMER_PASSWORD, salt);
    demoUser = await customers.create({
      name: DEMO_CUSTOMER_NAME,
      email: DEMO_CUSTOMER_EMAIL,
      password: hashed,
      cartData: {},
    });
    console.log(`Demo login: ${DEMO_CUSTOMER_EMAIL} / ${DEMO_CUSTOMER_PASSWORD}`);
  }

  const userId = String(demoUser._id);

  if ((await orderTable.count()) === 0) {
    const samples = await dishes.find({}, { orderBy: "created_at", limit: 4 });
    const mkItem = (f, qty) => ({
      _id: f._id,
      name: f.name,
      price: f.price,
      image: f.image,
      quantity: qty,
    });

    const addr = {
      firstName: "Demo",
      lastName: "Customer",
      email: DEMO_CUSTOMER_EMAIL,
      street: "123 Sample Street",
      city: "Mumbai",
      state: "MH",
      zipcode: "400001",
      country: "India",
      phone: "9999999999",
    };

    const orders = [];
    if (samples.length >= 2) {
      orders.push({
        userId,
        items: [mkItem(samples[0], 2), mkItem(samples[1], 1)],
        amount: samples[0].price * 2 + samples[1].price + 40,
        address: addr,
        status: "Food Processing",
        payment: false,
        paymentMethod: "COD",
        date: new Date(),
      });
      orders.push({
        userId,
        items: [mkItem(samples[1], 1)],
        amount: samples[1].price + 40,
        address: addr,
        status: "Out for delivery",
        payment: false,
        paymentMethod: "COD",
        date: new Date(Date.now() - 86400000),
      });
    }
    if (samples.length >= 3) {
      orders.push({
        userId,
        items: [mkItem(samples[2], 3)],
        amount: samples[2].price * 3 + 40,
        address: addr,
        status: "Delivered",
        payment: true,
        paymentMethod: "Online",
        date: new Date(Date.now() - 86400000 * 2),
      });
    }

    if (orders.length) {
      await createAll(orderTable, orders);
      console.log(`Orders: inserted ${orders.length}.`);
    }
  } else {
    console.log(`Orders: already ${await orderTable.count()} — skipped.`);
  }

  if ((await bookingTable.count()) === 0) {
    const t1 = await diningTables.findOne({ tableNumber: "1" });
    const t2 = await diningTables.findOne({ tableNumber: "5" });
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);

    const bookings = [];
    if (t1) {
      bookings.push({
        name: "Rahul Sharma",
        email: "rahul@example.com",
        phone: "9876543210",
        date: tomorrow,
        time: "19:00",
        guests: "4",
        tableId: t1._id,
        tableNumber: t1.tableNumber,
        tableName: t1.tableName,
        occasion: "Birthday",
        specialRequests: "Window seat if possible",
        status: "Confirmed",
        preOrderedItems: [],
        preOrderTotal: 0,
        hasPreOrder: false,
      });
    }
    if (t2) {
      bookings.push({
        name: "Priya Mehta",
        email: "priya@example.com",
        phone: "9123456780",
        date: tomorrow,
        time: "20:30",
        guests: "6",
        tableId: t2._id,
        tableNumber: t2.tableNumber,
        tableName: t2.tableName,
        occasion: "Anniversary",
        status: "Pending",
        preOrderedItems: [],
        preOrderTotal: 0,
        hasPreOrder: false,
      });
    }
    bookings.push({
      name: "Amit Verma",
      email: "amit@example.com",
      phone: "9988776655",
      date: new Date(Date.now() - 86400000),
      time: "13:00",
      guests: "2",
      tableId: null,
      tableNumber: "",
      status: "Completed",
      preOrderedItems: [],
      preOrderTotal: 0,
      hasPreOrder: false,
    });

    await createAll(bookingTable, bookings);
    console.log(`Bookings: inserted ${bookings.length}.`);
  } else {
    console.log(`Bookings: already ${await bookingTable.count()} — skipped.`);
  }

  await closeDB();
  console.log("Done — reload /admin.");
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
