import styled from "styled-components";
import Dashboard from "./components/Main/Dashboard";
import Landing from "./components/Landing/Landing";

const AppContainer = styled.div`
  width: 100%;
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  position: relative;
  background-color: ${({ theme }) => theme.color.background};
`;

export default function App() {
  return (
    <AppContainer>
      <Landing />
      <Dashboard />
    </AppContainer>
  );
}
