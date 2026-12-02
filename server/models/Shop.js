import mongoose from 'mongoose';

const ItemSchema = new mongoose.Schema({
  name: { type: String, required: true },
  qty: { type: Number, default: 1 },
  price: { type: Number, default: 0 },
});

const TransactionSchema = new mongoose.Schema({
  id: { type: Number, required: true },
  date: { type: String, default: () => new Date().toLocaleDateString('en-IN') },
  items: [ItemSchema],
  total: { type: Number, required: true },
  notes: { type: String, default: null },
  isPayment: { type: Boolean, default: false },
});

const ShopSchema = new mongoose.Schema(
  {
    id: { type: Number, required: true, unique: true },
    name: { type: String, required: true, trim: true },
    transactions: [TransactionSchema],
  },
  { timestamps: true }
);

export default mongoose.models.Shop || mongoose.model('Shop', ShopSchema);
