const Invoice = require('../models/Invoice');

exports.getDashboardStats = async (req, res, next) => {
  try {
    const [total, pending, approved, rejected, duplicate, recent] = await Promise.all([
      Invoice.countDocuments(),
      Invoice.countDocuments({ reviewStatus: 'pending_review' }),
      Invoice.countDocuments({ reviewStatus: 'approved' }),
      Invoice.countDocuments({ reviewStatus: 'rejected' }),
      Invoice.countDocuments({ 'duplicate.isDuplicate': true }),
      Invoice.find().sort({ createdAt: -1 }).limit(8)
    ]);
    res.json({
      success: true,
      data: {
        totalInvoices: total,
        pendingReview: pending,
        approvedInvoices: approved,
        rejectedInvoices: rejected,
        duplicateWarnings: duplicate,
        recentActivity: recent.map((invoice) => ({
          id: invoice._id,
          supplier: invoice.supplier?.name,
          invoiceNumber: invoice.invoice?.number,
          status: invoice.reviewStatus,
          processingStatus: invoice.processingStatus,
          isDuplicate: invoice.duplicate?.isDuplicate,
          createdAt: invoice.createdAt
        }))
      }
    });
  } catch (error) { next(error); }
};
