const express = require('express');
const router = express.Router();
const { documentUploadChunkSizeMb } = require('../config/env');
const documentChunkRawLimit = `${documentUploadChunkSizeMb}mb`;
const {
  getDocuments,
  getDocumentById,
  getDocumentEmbedToken,
  getDocumentEmbedByToken,
  getDocumentEmbedStreamByToken,
  getDocumentAccessUrl,
  initDocumentUpload,
  uploadDocumentChunk,
  completeDocumentUpload,
  createDocument,
  updateDocument,
  deleteDocument,
} = require('../controllers/documentController');
const { protect, adminOnly, optionalAuth } = require('../middlewares/authMiddleware');
const uploadDocument = require('../middlewares/uploadDocument');

router.get('/', optionalAuth, getDocuments);
router.get('/embed/:token/stream', getDocumentEmbedStreamByToken);
router.get('/embed/:token', getDocumentEmbedByToken);
router.get('/:docId/access-url', protect, getDocumentAccessUrl);
router.post('/upload/init', protect, adminOnly, initDocumentUpload);
router.put(
  '/upload/chunk',
  protect,
  adminOnly,
  express.raw({ type: 'application/octet-stream', limit: documentChunkRawLimit }),
  uploadDocumentChunk
);
router.post('/upload/complete', protect, adminOnly, completeDocumentUpload);
router.get('/:docId/embed-token', protect, getDocumentEmbedToken);
router.get('/:docId', optionalAuth, getDocumentById);
router.post('/', protect, adminOnly, uploadDocument.single('file'), createDocument);
router.put('/:docId', protect, adminOnly, updateDocument);
router.delete('/:docId', protect, adminOnly, deleteDocument);

module.exports = router;
