import Stripe from "stripe";
import User from "../models/UserModel.js";
import Premium from "../models/PremiumModel.js";
import dotenv from "dotenv";
import cron from 'cron'


dotenv.config();

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

// 1️⃣ Create Session (Payment Link)


export const createSession = async (req, res) => {
  try {
    const { email, plan } = req.body;

    if (!email || !plan) {
      return res.status(400).json({ message: "Email and plan are required." });
    }

    // Plan details
    const plans = {
      Starter: { price: 1500, name: "Starter Plan" }, // $15.00
      Plus: { price: 2000, name: "Plus Plan" },       // $20.00
      Max: { price: 3000, name: "Max Plan" },         // $30.00
    };

    const selectedPlan = plans[plan];
    if (!selectedPlan) {
      return res.status(400).json({ message: "Invalid plan selected." });
    }

    // Create Stripe Checkout Session
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card"],
      mode: "payment",
      customer_email: email,
      line_items: [
        {
          price_data: {
            currency: "usd",
            product_data: { name: selectedPlan.name },
            unit_amount: selectedPlan.price * 100, // convert to cents
          },
          quantity: 1,
        },
      ],
      metadata: { email, plan },
      success_url: `http://localhost:3000/payment-success`,
      cancel_url: `http://localhost:3000/payment-cancel`,
    });

    // Store session in DB
    await Premium.create({
      email,
      plan,
      price: selectedPlan.price,
      stripeSessionId: session.id,
      paymentStatus: "pending",
    });

    res.status(200).json({
      message: "Session created successfully",
      url: session.url,
    });
  } catch (error) {
    console.log(error);
    res.status(500).json({ message: error.message });
  }
};

// 2️⃣ Stripe Webhook (handle payment success)
export const webHook = async (req, res) => {
  try {
    const sig = req.headers["stripe-signature"];
    let event;

    try {
      event = stripe.webhooks.constructEvent(
        req.body,
        sig,
        process.env.STRIPE_WEBHOOK_SECRET
      );
    } catch (err) {
      console.log("Webhook signature error:", err.message);
      return res.status(400).send(`Webhook Error: ${err.message}`);
    }

    // Handle successful payment
    if (event.type === "checkout.session.completed") {
      const session = event.data.object;
      const email = session.metadata.email;
      const plan = session.metadata.plan;

      // Update User
      const expireDate = new Date();
      expireDate.setDate(expireDate.getDate() + 30); // 30-day premium

      await User.findOneAndUpdate(
        { email },
        {
          isPremium: true,
          premiumExpireDate: expireDate,
        },
        { new: true }
      );

      // Update Premium record
      await Premium.findOneAndUpdate(
        { stripeSessionId: session.id },
        {
          paymentStatus: "paid",
          startDate: new Date(),
          endDate: expireDate,
        }
      );
    }

    res.status(200).json({ received: true });
  } catch (error) {
    console.log(error);
    res.status(500).json({ message: "Webhook Error", error });
  }
};


// cron.schedule("0 0 * * *", async () => {
//   // Runs every midnight
//   await User.updateMany(
//     { premiumExpireDate: { $lt: new Date() } },
//     { isPremium: false }
//   );
//   console.log("Expired premium users reset.");
// });