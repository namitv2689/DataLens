import { createBrowserRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { Frame } from './parts/Frame.jsx'
import Account from './screens/Account.jsx'
import Compare from './screens/Compare.jsx'
import DataImport from './screens/DataImport.jsx'
import DataQuality from './screens/DataQuality.jsx'
import NotFound from './screens/NotFound.jsx'
import Overview from './screens/Overview.jsx'
import ProfitAndLoss from './screens/ProfitAndLoss.jsx'
import Report from './screens/Report.jsx'
import { SignInPage } from './screens/SignIn.jsx'
import Statistics from './screens/Statistics.jsx'
import SystemCheck from './screens/SystemCheck.jsx'
import Welcome from './screens/Welcome.jsx'

const router = createBrowserRouter([
  {
    element: <Frame />,
    children: [
      { path: '/', element: <Welcome /> },
      { path: '/overview', element: <Overview /> },
      { path: '/profit-and-loss', element: <ProfitAndLoss /> },
      { path: '/compare', element: <Compare /> },
      { path: '/data-import', element: <DataImport /> },
      { path: '/data-quality', element: <DataQuality /> },
      { path: '/statistics', element: <Statistics /> },
      { path: '/report', element: <Report /> },
      { path: '/account', element: <Account /> },
      { path: '/sign-in', element: <SignInPage key="sign-in" /> },
      { path: '/create-account', element: <SignInPage key="create" creating /> },
      { path: '/system-check', element: <SystemCheck /> },
      { path: '*', element: <NotFound /> },
    ],
  },
])

export default function App() {
  return <RouterProvider router={router} />
}
