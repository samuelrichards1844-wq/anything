"use client";

import { createContext, useContext, useState } from "react";

type NavVisibilityContextValue = {
  navVisible: boolean;
  setNavVisible: (visible: boolean) => void;
};

export const NavVisibilityContext = createContext<NavVisibilityContextValue>({
  navVisible: true,
  setNavVisible: () => {},
});

export function useNavVisibility() {
  return useContext(NavVisibilityContext);
}
