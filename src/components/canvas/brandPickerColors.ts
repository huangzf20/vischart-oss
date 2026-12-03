import { createContext, useContext } from 'react';

/**
 * Colors of the brand bound to the current canvas. Provided once by the canvas
 * page so every nested color picker can offer them without prop drilling.
 */
const BrandPickerColorsContext = createContext<string[]>([]);

export const BrandPickerColorsProvider = BrandPickerColorsContext.Provider;

export function useBrandPickerColors(): string[] {
  return useContext(BrandPickerColorsContext);
}
