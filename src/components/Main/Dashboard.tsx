import styled from "styled-components";
import Viz from "./Viz";
import Chat from "../Chat/Chat";
import ChartPane from "./ChartPane";
import { useUIStore } from "../../store/uiStore";

// Desktop layout: fixed-width chat rail on the left, map fills the rest.
const DashboardContainer = styled.div`
  display: flex;
  flex-direction: row;
  align-items: stretch;
  width: 100%;
  height: 100vh;
  position: relative;

  @media (max-width: 960px) {
    flex-direction: column;
    height: auto;
  }
`;

const Dashboard = () => {
  const isChartPaneOpen = useUIStore((s) => s.isChartPaneOpen);

  return (
    <DashboardContainer>
      <Chat />
      <Viz />
      {isChartPaneOpen && <ChartPane />}
    </DashboardContainer>
  );
};

export default Dashboard;
