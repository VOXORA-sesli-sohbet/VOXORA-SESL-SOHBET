'use strict';

function qualifiedTier(rows,paid) {
  return rows.reduce((highest,row)=>{
    const tier=row.tier,threshold=row.amount;
    return Number.isSafeInteger(tier)&&tier>0&&tier<=15&&Number.isSafeInteger(threshold)&&threshold>0&&paid>=threshold
      ?Math.max(highest,tier):highest;
  },0);
}

module.exports={qualifiedTier};
