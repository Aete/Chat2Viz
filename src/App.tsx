import styled from "styled-components";
import Dashboard from "./components/Main/Dashboard";
import Landing from "./components/Landing/Landing";
import type { VizMode } from "./components/Main/Viz";

const AppContainer = styled.div`
  width: 100%;
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  position: relative;
  background-color: ${({ theme }) => theme.color.background};
`;

// No router: "/contour" is the same app with the contour test view
// (vercel.json rewrites it to index.html).
const vizMode: VizMode =
  window.location.pathname.replace(/\/+$/, "") === "/contour" ? "contour" : "heatmap";

export default function App() {
  return (
    <AppContainer>
      <Landing />
      <Dashboard vizMode={vizMode} />
    </AppContainer>
  );
}
