import localFont from "next/font/local";

// IBM Plex Sans Thai (SIL OFL 1.1 ดู OFL.txt) เก็บไฟล์ในเว็บเอง ทุกเครื่องจึงเห็นตัวอักษรเดียวกัน
const thai = localFont({
  src: [
    { path: "./ibm-plex-sans-thai-thai-400-normal.woff2", weight: "400" },
    { path: "./ibm-plex-sans-thai-thai-500-normal.woff2", weight: "500" },
    { path: "./ibm-plex-sans-thai-thai-600-normal.woff2", weight: "600" },
  ],
  variable: "--font-plex-thai",
  display: "swap",
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+2D7, U+303, U+331, U+E01-E3A, U+E3F-E5B, U+200B-200D, U+25CC" }],
});

const latin = localFont({
  src: [
    { path: "./ibm-plex-sans-thai-latin-400-normal.woff2", weight: "400" },
    { path: "./ibm-plex-sans-thai-latin-500-normal.woff2", weight: "500" },
    { path: "./ibm-plex-sans-thai-latin-600-normal.woff2", weight: "600" },
  ],
  variable: "--font-plex-latin",
  display: "swap",
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0-FF, U+131, U+152-153, U+2BB-2BC, U+2C6, U+2DA, U+2DC, U+2013-2014, U+2018-201A, U+201C-201E, U+2022, U+2026, U+2039-203A, U+2044, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215" }],
});

export const fontVariables = `${thai.variable} ${latin.variable}`;
