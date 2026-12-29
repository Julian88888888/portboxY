/** Body modification options for Personal Stats (multi-select) */
export const BODY_MODIFICATION_OPTIONS = [
  { id: 'None', name: 'None' },
  { id: 'Botox', name: 'Botox (Paralyzing the muscles responsible for wrinkles)' },
  { id: 'Dermal Fillers', name: 'Dermal fillers (Restore lost volume in the face)' },
  { id: 'Forehead Lift', name: 'Forehead Lift (Removal of excess fat/skin of forehead)' },
  { id: 'Rhytidectomy', name: 'Facelift (Reduces wrinkling and loose skin of the face)' },
  { id: 'Blepharoplasty', name: 'Eyelid Surgery (Correcting droopy lids or under-eye bags)' },
  { id: 'Rhinoplasty', name: 'Nose Job (Reshaping the nose to enhance facial symmetry)' },
  { id: 'Cheek Augmentation', name: 'Cheek Augmentation (Enhance facial contours)' },
  { id: 'Chin Augmentation', name: 'Chin Augmentation (Add volume/definition to lower face)' },
  { id: 'Lip Augmentation', name: 'Lip Augmentation (Increase lip volume/shape)' },
  { id: 'Mammoplasty', name: 'Breast Augmentation (Changing size/shape/contour of breasts)' },
  { id: 'Mastopexy', name: 'Breast Lift (Raises and tightens sagging breasts)' },
  { id: 'Gluteoplasty', name: 'Buttock Augmentation (Improve look of the buttocks)' },
  { id: 'Abdominoplasty', name: 'Tummy Tuck (Achieve slimmer abdominal area)' },
  { id: 'Liposuction', name: 'Liposuction (Fat extraction to improve contouring)' },
  { id: 'Body Contouring', name: 'Body Contouring (Body sculpting to improve overall shape)' },
  { id: 'Ear Piercing', name: 'Ear Piercing (Object held through ear)' },
  { id: 'Surface Piercing', name: 'Surface Piercing (Bar object on same plane)' },
  { id: 'Body Piercing', name: 'Body Piercing (Object held/protruding on body part)' },
  { id: 'Neck Ring', name: 'Neck Ring (Multiple neck rings, stretching)' },
  { id: 'Pearling', name: 'Pearling (Genital beading)' },
  { id: 'Tattoos', name: 'Tattooing (Pigment injection under skin)' },
  { id: 'Eye Tattooing', name: 'Eye Tattooing (Sclera pigment injection)' },
  { id: 'Transdermal Implant', name: 'Transdermal Implant (Object exits skin)' },
  { id: 'Subdermal Implants', name: 'Subdermal Implants (Object below skin)' },
  { id: 'Human Branding', name: 'Human Branding (Design scarification)' },
  { id: 'Tooth Sharpening', name: 'Tooth Sharpening (Animal appearance)' },
  { id: 'Tongue Splitting', name: 'Tongue Splitting (Tongue sliced)' },
  { id: 'Ring Stretching', name: 'Ring Stretching (Lip plate, extended earlobe)' },
  { id: 'Biohacking', name: 'Biohacking (Bionic parts/limbs, RFID/Magnetic)' },
];

/** Retired options: no longer selectable, kept so already saved profiles still show readable labels */
export const LEGACY_BODY_MODIFICATION_OPTIONS = [
  { id: 'tattoo-small', name: 'Tattoo (Small)' },
  { id: 'tattoo-medium', name: 'Tattoo (Medium)' },
  { id: 'tattoo-large', name: 'Tattoo (Large)' },
  { id: 'tattoo-sleeve', name: 'Tattoo (Full Sleeve)' },
  { id: 'tattoo-multiple', name: 'Tattoo (Multiple)' },
  { id: 'ear-piercing', name: 'Ear Piercing' },
  { id: 'nose-piercing', name: 'Nose Piercing' },
  { id: 'lip-piercing', name: 'Lip Piercing' },
  { id: 'eyebrow-piercing', name: 'Eyebrow Piercing' },
  { id: 'tongue-piercing', name: 'Tongue Piercing' },
  { id: 'naval-piercing', name: 'Naval Piercing' },
  { id: 'septum-piercing', name: 'Septum Piercing' },
  { id: 'multiple-piercings', name: 'Multiple Piercings' },
  { id: 'scars', name: 'Scar(s)' },
  { id: 'birthmarks', name: 'Birthmark(s)' },
  { id: 'stretch-marks', name: 'Stretch Marks' },
  { id: 'freckles', name: 'Freckles' },
  { id: 'braces', name: 'Braces' },
  { id: 'dental-work', name: 'Dental Work' },
  { id: 'vitiligo', name: 'Vitiligo' },
  { id: 'skin-condition', name: 'Skin Condition' },
  { id: 'hair-extensions', name: 'Hair Extensions' },
  { id: 'wigs', name: 'Wigs' },
  { id: 'glasses', name: 'Glasses' },
  { id: 'contacts', name: 'Contacts' },
  { id: 'limb-difference', name: 'Limb Difference' },
  { id: 'mobility-aid', name: 'Mobility Aid' },
];

const ALL_OPTIONS = [...BODY_MODIFICATION_OPTIONS, ...LEGACY_BODY_MODIFICATION_OPTIONS];

export const normalizeBodyModificationValue = (value) => {
  if (Array.isArray(value)) {
    return value.map((item) => String(item || '').trim()).filter(Boolean);
  }
  if (typeof value === 'string' && value.trim()) {
    return value.split(',').map((item) => item.trim()).filter(Boolean);
  }
  return [];
};

export const formatBodyModificationDisplay = (value, fallback = '') => {
  const tokens = normalizeBodyModificationValue(value);
  if (!tokens.length) return fallback;
  return tokens
    .map((token) => {
      const byId = ALL_OPTIONS.find((o) => o.id === token);
      if (byId) return byId.name;
      const byName = ALL_OPTIONS.find(
        (o) => o.name.toLowerCase() === token.toLowerCase()
      );
      return byName ? byName.name : token;
    })
    .join(', ');
};
