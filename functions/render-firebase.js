'use strict';

const {readdirSync,readFileSync}=require('node:fs');
const {join}=require('node:path');

function findRenderFirebaseCredentials(projectId,directory='/etc/secrets') {
  let files;
  try {
    files=readdirSync(directory,{withFileTypes:true});
  } catch (error) {
    if(error.code==='ENOENT')return null;
    throw error;
  }
  const matches=[];
  for(const file of files){
    if(!(file.isFile()||file.isSymbolicLink())||!/^firebase[-_].*\.json$/i.test(file.name))continue;
    const path=join(directory,file.name);
    try {
      const value=JSON.parse(readFileSync(path,'utf8'));
      if(value.type==='service_account'&&value.project_id===projectId&&value.private_key&&value.client_email)
        matches.push(path);
    } catch {
      // A non-service-account secret is irrelevant to Application Default Credentials.
    }
  }
  return matches.length===1?matches[0]:null;
}

module.exports={findRenderFirebaseCredentials};
