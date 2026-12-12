import { createGlobalStyle } from "styled-components";

const GlobalStyle = createGlobalStyle`
  html, body {
    background-color: ${({ theme }) => theme.color.background};
    color: ${({ theme }) => theme.color.textPrimary};
    font-family: ${({ theme }) => theme.fontFamily.sans};
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
  }

  /* reset.css makes body a centered flex box; let the app fill it */
  #root {
    width: 100%;
  }

  *, *::before, *::after {
    box-sizing: border-box;
  }

  button, input, select, textarea {
    font: inherit;
    color: inherit;
  }

  ::selection {
    background-color: ${({ theme }) => theme.color.interactive};
    color: ${({ theme }) => theme.color.textOnColor};
  }
`;

export default GlobalStyle;
