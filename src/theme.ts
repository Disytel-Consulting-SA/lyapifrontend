import { createTheme } from "@mui/material/styles";
import type { PaletteMode } from "@mui/material";


export function createLibertyaTheme(mode: PaletteMode) {
  const dark = mode === "dark";

  return createTheme({
    palette: {
      mode,

      primary: {
        main: "#E2A92D",
        dark: "#BE8224",
        contrastText: "#000000",
      },

      secondary: {
        main: dark ? "#C0C0C0" : "#616A6F",
      },

      text: {
        primary: dark ? "#FFFFFF" : "#000000",
        secondary: dark ? "#C0C0C0" : "#616A6F",
      },

      background: {
        default: dark ? "#121212" : "#FFFFFF",
        paper: dark ? "#1E1E1E" : "#FFFFFF",
      },

      divider: dark ? "#616A6F" : "#C0C0C0",
    },

    typography: {
      fontFamily: '"Exo 2", sans-serif',
      fontSize: 13,

      h4: {
        fontWeight: 600,
      },

      h5: {
        fontWeight: 600,
      },

      h6: {
        fontWeight: 600,
      },

      button: {
        fontWeight: 600,
        textTransform: "none",
      },
    },

    shape: {
      borderRadius: 6,
    },

    components: {
      MuiTextField: {
        defaultProps: {
          size: "small",
          margin: "dense",
        },
      },

      MuiFormHelperText: {
        styleOverrides: {
          root: {
            fontSize: "0.65rem",
            lineHeight: 1.1,
            marginTop: 2,
          },
        },
      },

      MuiFormControl: {
        defaultProps: {
          size: "small",
          margin: "dense",
        },
        styleOverrides: {
          marginDense: {
            marginTop: 5,
            marginBottom: 2,
          },
        },
      },

      MuiTableCell: {
        styleOverrides: {
          sizeSmall: {
            "&:not(.MuiTableCell-paddingCheckbox):not(.MuiTableCell-paddingNone)": {
              paddingBlock: 4,
            },
          },
        },
      },

      MuiAutocomplete: {
        defaultProps: {
          size: "small",
        },
      },
      MuiButton: {
        styleOverrides: {
          root: ({ ownerState }) => ({
            boxShadow: "none",

            ...(ownerState.variant === "contained" &&
            ownerState.color === "primary"
              ? {
                  backgroundColor: "#E2A92D",
                  color: "#000000",

                  "&:hover": {
                    backgroundColor: "#BE8224",
                    boxShadow: "none",
                  },
                }
              : {}),
          }),
        },
      },

      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            "&.Mui-focused .MuiOutlinedInput-notchedOutline": {
              borderColor: "#E2A92D",
            },
          },
        },
      },

      MuiInputLabel: {
        styleOverrides: {
          root: {
            "&.Mui-focused": {
              color: "#BE8224",
            },

            /*
            * Resalta únicamente el asterisco que MUI
            * agrega a los campos obligatorios.
            */
            "& .MuiFormLabel-asterisk": {
              color: "#D32F2F",
              fontWeight: 700,
              fontSize: "1.1em",
            },
          },
        },
      },

      MuiCheckbox: {
        styleOverrides: {
          root: {
            "&.Mui-checked": {
              color: "#E2A92D",
            },
          },
        },
      },

      MuiListItemButton: {
        styleOverrides: {
          root: {
            "&.Mui-selected": {
              backgroundColor: "#E2A92D",
              color: "#000000",
            },

            "&.Mui-selected:hover": {
              backgroundColor: "#BE8224",
            },
          },
        },
      },
    },
  });
}