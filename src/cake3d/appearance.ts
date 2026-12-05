export type CakeAppearance = {
  weight: number;
  shape: number;
  sponge: number;
  filling: number;
  cream: number;
  color: string;
  decoration: number;
  inscription: string;
};

export const weightScales = [.88, 1, 1.08, 1.18];
export const spongeTints = ['#ffffff', '#785044', '#9dc878'];
export const spongeColors = ['#d3a571', '#825240', '#9ca362'];
export const fillingColors = ['#741029', '#531226', '#ae6931', '#a22b42'];
export const fillingHighlights = ['#ac2344', '#801730', '#d99951', '#df4763'];
export const creamColors = ['#ffe9d0', '#fff6e8', '#593326'];
