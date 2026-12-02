// Amenities an organiser can tick for an event, with simple line icons. Keys match _amenity_keys() in the database.
const I = (d) => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>
);

export const AMENITIES = [
  { key: 'water', label: 'Drinking water', icon: I(<><path d="M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z" /><path d="M9.5 15.5a2.5 2.5 0 0 0 2.5 2.5" /></>) },
  { key: 'refreshments', label: 'Refreshments', icon: I(<><path d="M4 8h12v6a5 5 0 0 1-10 0V8z" /><path d="M16 9h2a2.5 2.5 0 0 1 0 5h-2" /><path d="M7 4c0 1 1 1 1 2M10 4c0 1 1 1 1 2M13 4c0 1 1 1 1 2" /></>) },
  { key: 'breakfast', label: 'Breakfast', icon: I(<><circle cx="12" cy="13" r="7" /><circle cx="12" cy="13" r="3" /><path d="M3 4v7M5 4v7M3 8h2M21 4c-1.5 0-2 2-2 4v8" /></>) },
  { key: 'hydration', label: 'Hydration stations', icon: I(<><path d="M9 3h6v2l1 2v12a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V7l1-2V3z" /><path d="M8 11h8M8 15h8" /></>) },
  { key: 'medical', label: 'First aid on site', icon: I(<><rect x="3" y="6" width="18" height="14" rx="2" /><path d="M9 6V4h6v2M12 10v6M9 13h6" /></>) },
  { key: 'washrooms', label: 'Washrooms', icon: I(<><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M12 4v16M7.5 9a1 1 0 1 0 0-.01M7.5 11v5M16.5 9a1 1 0 1 0 0-.01M15 11l1.5 4 1.5-4" /></>) },
  { key: 'parking', label: 'Parking', icon: I(<><rect x="4" y="4" width="16" height="16" rx="3" /><path d="M9.5 17V7h3.5a3 3 0 0 1 0 6H9.5" /></>) },
  { key: 'bag_drop', label: 'Bag drop', icon: I(<><rect x="4" y="8" width="16" height="12" rx="2" /><path d="M9 8V6a3 3 0 0 1 6 0v2M4 13h16" /></>) },
  { key: 'bib', label: 'Race bib', icon: I(<><rect x="4" y="5" width="16" height="14" rx="2" /><path d="M8 5l-1-2M16 5l1-2M9 15h6M9 11h6" /></>) },
  { key: 'timing', label: 'Timed run', icon: I(<><circle cx="12" cy="13" r="8" /><path d="M12 9v4l3 2M9 2h6M19 5l1.5 1.5" /></>) },
  { key: 'pacers', label: 'Pacers', icon: I(<><circle cx="14" cy="4.5" r="1.8" /><path d="M9 21l3-6-2-2 2-4 3 2 3-1M6 12l3-3 3 1" /><path d="M14 13l2 3 1 5" /></>) },
  { key: 'medal', label: 'Finisher medal', icon: I(<><circle cx="12" cy="15" r="5" /><path d="M8.5 11L6 3h4l2 5 2-5h4l-2.5 8" /></>) },
  { key: 'tshirt', label: 'Event T-shirt', icon: I(<><path d="M8 4l4 2 4-2 5 3-2 4-2-1v10H7V10l-2 1-2-4 5-3z" /></>) },
  { key: 'certificate', label: 'Certificate', icon: I(<><rect x="3" y="5" width="18" height="12" rx="2" /><path d="M7 9h10M7 12h6M15 17l-1 4 2-1 2 1-1-4" /></>) },
  { key: 'photos', label: 'Event photos', icon: I(<><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M8 7l1.5-3h5L16 7" /><circle cx="12" cy="13.5" r="3.5" /></>) },
  { key: 'prizes', label: 'Prizes', icon: I(<><path d="M7 4h10v4a5 5 0 0 1-10 0V4z" /><path d="M7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4M12 13v4M8 21h8M9 17h6" /></>) },
  { key: 'music', label: 'Music', icon: I(<><path d="M9 18V6l10-2v12" /><circle cx="6.5" cy="18" r="2.5" /><circle cx="16.5" cy="16" r="2.5" /></>) },
  { key: 'shuttle', label: 'Shuttle / transport', icon: I(<><rect x="3" y="5" width="18" height="12" rx="3" /><path d="M3 11h18M7 17v2M17 17v2M7 14h.01M17 14h.01" /></>) },
];

export const amenity = (key) => AMENITIES.find((a) => a.key === key);
