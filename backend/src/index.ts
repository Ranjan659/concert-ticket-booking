import "dotenv/config";
import express from "express";
import cors from "cors";
import ticketRoutes from "./routes/tickets.route";
import { errorHandler } from "./middlewares/errorhandler.middleware";

export const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(cors());
app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.use("/api", ticketRoutes);
app.use(errorHandler);

if (process.env.NODE_ENV !== "test") {
  app.listen(PORT, () => {
    console.log(`Concert Ticket API running on http://localhost:${PORT}`);
  });
}
