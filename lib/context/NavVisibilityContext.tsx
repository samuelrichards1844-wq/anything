"use client";

import { createContext, useContext } from "react";

type NavVisibilityContextValue = {
  navVisible: boolean;
  setNavVisible: (visible: boolean) => void;
  navTitle: string;
  setNavTitle: (title: string) => void;
};

export const NavVisibilityContext = createContext<NavVisibilityContextValue>({
  navVisible: true,
  setNavVisible: () => {},
  navTitle: "",
  setNavTitle: () => {},
});

export function useNavVisibility() {
  return useContext(NavVisibilityContext);
}
