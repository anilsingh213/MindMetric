const mongoose = require('mongoose');

const journalEntrySchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  prompt: { type: String, trim: true, maxlength: 240, default: '' },
  body: { type: String, required: true, trim: true, minlength: 1, maxlength: 10000 }
}, { timestamps: true });

journalEntrySchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model('JournalEntry', journalEntrySchema);
