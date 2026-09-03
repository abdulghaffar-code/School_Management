/** Consistent success envelope for every endpoint. */
function sendSuccess(res, statusCode, data, meta) {
  const body = { success: true, data };
  if (meta) body.meta = meta;
  return res.status(statusCode).json(body);
}

/** Consistent list envelope: { data: [...], meta: { page, pageSize, total, totalPages } }. */
function sendList(res, items, meta) {
  return res.status(200).json({ success: true, data: items, meta });
}

module.exports = { sendSuccess, sendList };
