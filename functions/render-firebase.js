'use strict';

const {createHash}=require('node:crypto');
const {readdirSync,readFileSync}=require('node:fs');
const {join}=require('node:path');

function findRenderFirebaseCredentials(projectId,directories=['/etc/secrets']) {
  const matches=new Map();
  for(const directory of directories){
    let files;
    try {
      files=readdirSync(directory,{withFileTypes:true});
    } catch (error) {
      if(error.code==='ENOENT')continue;
      throw error;
    }
    for(const file of files){
      if(!(file.isFile()||file.isSymbolicLink())||!/^firebase[-_]/i.test(file.name))continue;
      const path=join(directory,file.name);
      try {
        const value=JSON.parse(readFileSync(path,'utf8'));
        if(value.type!=='service_account'||value.project_id!==projectId||!value.private_key||!value.client_email)
          continue;
        const key=createHash('sha256').update(value.client_email+'\n'+value.private_key).digest('hex');
        if(!matches.has(key))matches.set(key,path);
      } catch {
        // A non-service-account secret is irrelevant to Application Default Credentials.
      }
    }
  }
  return matches.size===1?matches.values().next().value:null;
}

module.exports={findRenderFirebaseCredentials};
