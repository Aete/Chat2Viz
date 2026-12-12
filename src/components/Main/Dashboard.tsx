import styled from "styled-components";
import Viz from "./Viz";
import Chat from "../Chat/Chat";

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
  return (
    <DashboardContainer>
      <Chat />
      <Viz />
    </DashboardContainer>
  );
};

export default Dashboard;
