import { useAppStore } from '../store';
import { ACCENT_COLORS } from '../constants';

export const useTheme = () => {
  const { dark, accentColor, uiThemeStyle, warmNightTheme } = useAppStore();

  const accHex = ACCENT_COLORS.find((c) => c.id === accentColor)?.hex ?? "#007AFF";
  const isPixel = uiThemeStyle === "pixel";
  const isNormal = uiThemeStyle === "normal";
  const isGlass = uiThemeStyle === "glass";

  const pixelBg = dark ? "#2d2438" : "#ebe5f5";
  const pixelSurface = dark ? "#3a3048" : "#e0d8ec";
  const pixelText = dark ? "#e8e0f5" : "#4a3f5c";
  const pixelAcc = "#8b6fb0";
  const pixelSep = dark ? "#5a4d6b" : "#c4b8d4";
  const pixelInput = dark ? "#352d42" : "#ddd5e8";
  const pixelSub = dark ? "#a098b0" : "#6b5d7d";

  const glassLightCard = "rgba(248,251,255,.48)";
  const glassLightCardBorder = "rgba(190,210,240,.4)";
  const glassLightPill = "rgba(250,252,255,.52)";
  const glassLightPillBorder = "rgba(200,218,245,.45)";
  const glassLightInput = "rgba(255,255,255,.45)";
  const glassLightInputBorder = "rgba(180,200,230,.3)";

  const theme = {
    bg: isPixel ? pixelBg : (dark ? (warmNightTheme ? "#1a1510" : "#000") : (isGlass ? "#e6f0ff" : "#F2F2F7")),
    card: isPixel ? pixelSurface : (isGlass ? (dark ? "rgba(255,255,255,.09)" : glassLightCard) : (dark ? "#1C1C1E" : "#FFFFFF")),
    surface: isPixel ? pixelSurface : (isGlass ? (dark ? "rgba(18,18,24,.92)" : glassLightPill) : (dark ? "#2C2C2E" : "#FFFFFF")),
    text: isPixel ? pixelText : (dark ? "#FFFFFF" : "#1C1C1E"),
    sub: isPixel ? pixelSub : (dark ? "#98989F" : "#6E6E73"),
    dim: isPixel ? pixelSub : (dark ? "#636366" : "#8E8E93"),
    sep: isPixel ? pixelSep : (isGlass ? (dark ? "rgba(255,255,255,.1)" : glassLightCardBorder) : (dark ? "rgba(84,84,88,.4)" : "rgba(60,60,67,.15)")),
    input: isPixel ? pixelInput : (isGlass ? (dark ? "rgba(255,255,255,.08)" : glassLightInput) : (dark ? "#2C2C2E" : "#E5E5EA")),
    acc: isPixel ? pixelAcc : accHex,
    bubble: isPixel ? (dark ? "#352d42" : "#ddd5e8") : (dark ? "#2C2C2E" : "#E5E5EA"),
    bubbleMe: isPixel ? pixelAcc : accHex,
    header: isPixel ? pixelSurface : (isGlass ? (dark ? "rgba(18,18,24,.95)" : glassLightPill) : (dark ? "rgba(28,28,30,.98)" : "rgba(255,255,255,.98)")),
    nav: isPixel ? pixelSurface : (isGlass ? (dark ? "rgba(18,18,24,.95)" : glassLightPill) : (dark ? "rgba(28,28,30,.95)" : "rgba(255,255,255,.95)")),
    radius: isPixel ? 0 : 12,
    radiusLg: isPixel ? 0 : 16,
    radiusXl: isPixel ? 0 : 20,
    shadow: isPixel ? "none" : (dark ? "0 2px 20px rgba(0,0,0,.4)" : "0 2px 12px rgba(0,0,0,.06), 0 1px 3px rgba(0,0,0,.04)"),
    shadowSm: isPixel ? "none" : (dark ? "0 1px 4px rgba(0,0,0,.25)" : "0 1px 3px rgba(0,0,0,.06)"),
    glassOverlay: isNormal ? (dark ? "#020308" : "#e6f0ff") : isPixel ? pixelBg : (dark ? "rgba(0,0,0,.52)" : "rgba(40,60,100,.22)"),
    glassOverlayBlur: isNormal || isPixel ? "none" : "blur(14px)",
    glassCard: isNormal ? (dark ? "rgba(12,12,16,.98)" : "rgba(255,255,255,.98)") : isPixel ? pixelSurface : (dark ? "rgba(255,255,255,.09)" : glassLightCard),
    glassCardBlur: isNormal || isPixel ? "none" : "blur(20px) saturate(130%)",
    glassCardBorder: isNormal ? (dark ? "rgba(84,84,88,.4)" : "rgba(60,60,67,.2)") : isPixel ? pixelSep : (dark ? "rgba(255,255,255,.1)" : glassLightCardBorder),
    glassPillBg: isNormal ? (dark ? "rgba(28,28,30,.95)" : "rgba(255,255,255,.95)") : isPixel ? pixelSurface : (dark ? "rgba(255,255,255,.1)" : glassLightPill),
    glassPillBorder: isNormal ? (dark ? "rgba(84,84,88,.3)" : "rgba(60,60,67,.15)") : isPixel ? pixelSep : (dark ? "rgba(255,255,255,.12)" : glassLightPillBorder),
    glassPillBlur: isNormal || isPixel ? "none" : "blur(24px) saturate(130%)",
    glassInputBg: isNormal ? (dark ? "rgba(44,44,46,.92)" : "rgba(255,255,255,.96)") : isPixel ? pixelInput : (dark ? "rgba(255,255,255,.08)" : glassLightInput),
    glassInputBorder: isNormal ? (dark ? "rgba(84,84,88,.3)" : "rgba(60,60,67,.15)") : isPixel ? pixelSep : (dark ? "rgba(255,255,255,.1)" : glassLightInputBorder),
    drawerBg: isGlass ? (dark ? "rgba(18,18,24,.95)" : glassLightPill) : (dark ? "rgba(12,12,16,.92)" : "rgba(255,255,255,.94)"),
  };

  const blur = isNormal || isPixel ? {} : { backdropFilter: "blur(24px) saturate(180%)", WebkitBackdropFilter: "blur(24px) saturate(180%)" };

  return { theme, blur, isPixel, isNormal, isGlass };
};
