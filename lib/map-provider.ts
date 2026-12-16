// Shared by route geometry and peak location maps. Browser HTTP caching and
// Referer are preserved; there is no tile prefetch or offline download.
export const MAP_TILE_URL="https://tile.openstreetmap.org/{z}/{x}/{y}.png";
export const MAP_TILE_OPTIONS={maxZoom:19,keepBuffer:0,updateWhenIdle:true,referrerPolicy:"strict-origin-when-cross-origin",attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'} as const;
