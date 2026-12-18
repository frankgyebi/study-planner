'use strict';
/**
 * Shared toJSON helpers.
 *
 * Mongoose applies the *child* model's toJSON transform before the parent's, so a
 * populated reference arrives here already flattened to `{ id, name, ... }` — it has
 * no `_id` any more. `flattenRef` handles both shapes (populated object vs raw id).
 */
function flattenRef(value, fields = ['name', 'colour']) {
  if (!value) return null;
  if (typeof value === 'object' && !(value instanceof Date)) {
    const id = value.id || value._id?.toString?.();
    if (!id) return null;
    const out = { id };
    fields.forEach((f) => { if (value[f] !== undefined) out[f] = value[f]; });
    return out;
  }
  return value.toString();
}

/** Standard document transform: expose `id`, hide `_id`/`__v`, flatten the listed refs. */
const baseTransform = (refs = []) => (_doc, ret) => {
  ret.id = ret._id?.toString?.() ?? ret.id;
  delete ret._id;
  delete ret.__v;
  if (ret.user) ret.user = ret.user.toString();
  refs.forEach((field) => { ret[field] = flattenRef(ret[field]); });
  return ret;
};

module.exports = { flattenRef, baseTransform };
