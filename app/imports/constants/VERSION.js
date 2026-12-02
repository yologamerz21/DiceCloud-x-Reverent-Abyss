import { parseVersion } from '/imports/constants/RA_VERSION';

// RA: the server's version is TAC's `git describe` output, for example
// "tac-v1.0.0-3-ga1b2c3d". On the A1 there is no git checkout, so update.sh
// bakes it into the image as CONTAINER_VERSION. It is also the compute version:
// a character computed under a different version is recomputed when opened, so
// it must change with every deploy (it used to be stuck at GIT_VERSION_FAIL).
const VERSION = Meteor.isClient ?
  'CLIENT' :
  process.env.CONTAINER_VERSION || getVersionFromGit();

// RA: the label shown in the app ("v1.0.0", "v1.0.0+3" or "dev") plus the
// commit and branch for its tooltip. Server only.
export const APP_VERSION = Meteor.isClient ?
  undefined :
  parseVersion(VERSION, process.env.CONTAINER_BRANCH || getBranchFromGit());

export default VERSION;

function runGit(command){
  return require('child_process')
    .execSync(command, { stdio: ['ignore', 'pipe', 'ignore'] })
    .toString().trim();
}

function getVersionFromGit(){
  try {
    return runGit('git describe --tags --match "tac-v*" --long --always');
  } catch (e){
    return 'GIT_VERSION_FAIL'
  }
}

function getBranchFromGit(){
  try {
    const branch = runGit('git rev-parse --abbrev-ref HEAD');
    return branch === 'HEAD' ? undefined : branch;
  } catch (e){
    return undefined;
  }
}
