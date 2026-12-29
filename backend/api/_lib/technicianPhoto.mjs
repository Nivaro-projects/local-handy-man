import { randomUUID } from 'node:crypto';
import { supabaseAdmin } from './supabaseAdmin.mjs';

const SIDE = 512;
const MAX_BYTES = 400 * 1024;
const LINK_SECONDS = 600;
const OPEN_JOB = ['Assigned', 'Accepted', 'In Progress'];

const table = () => supabaseAdmin.from('technician_photos');
const bucket = () => supabaseAdmin.storage.from('technician-photos');

/**
 * Rebuilds a 512 by 512 JPEG from only the parts that draw the picture. GPS, camera details, comments and anything
 * hidden after the end are left out. Returns null for every other file.
 * shortcut: the pixels are not decoded, because an admin looks at every photo before a customer can.
 */
export function cleanJpeg(input) {
  if (input.length < 4 || input.length > MAX_BYTES || input.readUInt16BE(0) !== 0xffd8) return null;
  const keep = [input.subarray(0, 2)];
  let at = 2;
  let sized = false;
  let drawn = false;
  while (at + 1 < input.length) {
    if (input[at] !== 0xff) return null;
    if (input[at + 1] === 0xff) { at += 1; continue; }
    const marker = input[at + 1];
    if (marker === 0xd9) return sized && drawn ? Buffer.concat([...keep, Buffer.from([0xff, 0xd9])]) : null;
    if (at + 4 > input.length) return null;
    const end = at + 2 + input.readUInt16BE(at + 2);
    if (end < at + 4 || end > input.length) return null;
    const part = input.subarray(at, end);
    at = end;
    if ((marker >= 0xe0 && marker <= 0xef) || marker === 0xfe) continue;
    if (marker >= 0xc0 && marker <= 0xc2) {
      if (sized || part.length < 10 || part.readUInt16BE(5) !== SIDE || part.readUInt16BE(7) !== SIDE) return null;
      sized = true;
    } else if (marker === 0xda) {
      if (!sized) return null;
      const from = at;
      // Picture data runs to the next real marker. FF00 is a plain FF byte, and FFD0 to FFD7 only split the data.
      while (at + 1 < input.length && !(input[at] === 0xff && input[at + 1] !== 0 && !(input[at + 1] >= 0xd0 && input[at + 1] <= 0xd7))) at += 1;
      keep.push(part, input.subarray(from, at));
      drawn = true;
      continue;
    } else if (![0xc4, 0xdb, 0xdd].includes(marker)) {
      return null;
    }
    keep.push(part);
  }
  return null;
}

async function rowOf(technicianId) {
  const { data, error } = await table().select('approved_path, pending_path, refused').eq('technician_id', technicianId).maybeSingle();
  if (error) throw error;
  return data;
}

/** Short links for these paths, as a Map. A file that is missing gets no link. */
async function links(paths) {
  if (!paths.length) return new Map();
  const { data, error } = await bucket().createSignedUrls(paths, LINK_SECONDS);
  if (error) throw error;
  return new Map(data.filter((d) => d.signedUrl && !d.error).map((d) => [d.path, d.signedUrl]));
}

async function deleteReplaced(path) {
  if (!path) return;
  const { error } = await bucket().remove([path]);
  // Not shown to anybody any more. removePhoto() deletes it later, with the rest of the folder.
  if (error) console.error('replaced technician photo was not deleted:', error.message);
}

/** What the technician sees: the photo waiting for a check if there is one, else the approved one. */
export async function ownPhoto(technicianId) {
  const row = await rowOf(technicianId);
  const path = row?.pending_path || row?.approved_path;
  const state = row?.pending_path ? 'waiting' : row?.refused ? 'refused' : row?.approved_path ? 'approved' : 'none';
  return { state, url: path ? (await links([path])).get(path) ?? null : null };
}

/** The new photo waits for an admin. The approved one stays in use, and nothing is deleted until both saves worked. */
export async function savePhoto(technicianId, base64) {
  if (typeof base64 !== 'string' || base64.length > MAX_BYTES * 1.4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) return false;
  const file = cleanJpeg(Buffer.from(base64, 'base64'));
  if (!file) return false;
  const before = await rowOf(technicianId);
  const path = `${technicianId}/${randomUUID()}.jpg`;
  const { error: uploadError } = await bucket().upload(path, file, { contentType: 'image/jpeg' });
  if (uploadError) throw uploadError;
  const { data: saved, error } = await table()
    .upsert({ technician_id: technicianId, pending_path: path, refused: false, updated_at: new Date().toISOString() })
    .select('approved_path').single();
  if (error) {
    await deleteReplaced(path);
    throw error;
  }
  // An admin can approve the waiting photo while this one uploads. It is in use then, so it stays.
  if (before?.pending_path !== saved.approved_path) await deleteReplaced(before?.pending_path);
  return true;
}

/** Clears the row first, so nobody can be shown a photo that is being deleted. Safe to run again after a failure. */
export async function removePhoto(technicianId) {
  const { error } = await table().delete().eq('technician_id', technicianId);
  if (error) throw error;
  const { data: files, error: listError } = await bucket().list(technicianId, { limit: 1000 });
  if (listError) throw listError;
  if (!files.length) return;
  const { error: deleteError } = await bucket().remove(files.map((f) => `${technicianId}/${f.name}`));
  if (deleteError) throw deleteError;
}

/** Links for the customer's own open jobs only, by booking. */
export async function photosForCustomer(customerId) {
  const { data, error } = await supabaseAdmin
    .from('bookings')
    .select('id, technician:technicians!inner(status, photo:technician_photos!inner(approved_path))')
    .eq('customer_id', customerId).in('status', OPEN_JOB).eq('technician.status', 'Approved');
  if (error) throw error;
  const jobs = data.map((b) => [b.id, b.technician.photo?.approved_path]).filter(([, path]) => path);
  const urls = await links([...new Set(jobs.map(([, path]) => path))]);
  return Object.fromEntries(jobs.filter(([, path]) => urls.has(path)).map(([id, path]) => [id, urls.get(path)]));
}

/** Every photo, for the admin list. `id` names the exact file the admin is looking at. */
export async function photosForAdmin() {
  const { data, error } = await table().select('technician_id, approved_path, pending_path');
  if (error) throw error;
  const urls = await links(data.flatMap((r) => [r.approved_path, r.pending_path]).filter(Boolean));
  return data.map((r) => ({
    technicianId: r.technician_id,
    approvedUrl: urls.get(r.approved_path) ?? null,
    waiting: r.pending_path ? { id: r.pending_path, url: urls.get(r.pending_path) ?? null } : null,
  }));
}

/** Decides on the photo the admin saw. False when the technician has changed it since. */
export async function decidePhoto(technicianId, photoId, approve) {
  const before = await rowOf(technicianId);
  if (!photoId || before?.pending_path !== photoId) return false;
  const { data, error } = await table()
    .update({ pending_path: null, refused: !approve, updated_at: new Date().toISOString(), ...(approve ? { approved_path: photoId } : {}) })
    .eq('technician_id', technicianId).eq('pending_path', photoId).select('technician_id');
  if (error) throw error;
  if (!data.length) return false;
  await deleteReplaced(approve ? before.approved_path : photoId);
  return true;
}
