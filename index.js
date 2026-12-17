import { registerRootComponent } from 'expo';

// Importing lib/tracking first registers the periodic background activity
// sync task at top level, as expo-task-manager requires, so it is defined
// even when Android launches the app headlessly in the background.
import './lib/tracking';
import App from './App';

registerRootComponent(App);
