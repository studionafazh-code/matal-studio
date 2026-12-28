// نفس الألوان والإعدادات اللي كانت في index.html
module.exports = {
  content: ["../index.html"],
  theme: {
    extend: {
      fontFamily: { arabic: ['"IBM Plex Sans Arabic"', "sans-serif"] },
      colors: {
        matal: {
          navy: "#1F2633",
          navyLight: "#283040",
          gold: "#CCA97D",
          goldHover: "#B99466",
          sage: "#415950",
          cream: "#F3F0EA",
          cardWhite: "#FAF8F5",
          cardSage: "#EBF0EC",
          cardSand: "#ECE5DB",
          ink: "#1F2633",
          muted: "#5D6470",
        },
      },
    },
  },
};
