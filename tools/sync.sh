#!/bin/bash
# copy the working tree into the repository checkout
R=/home/claude/humanlab; mkdir -p $R/site $R/pipeline $R/tools $R/licenses
rm -rf $R/site; cp -r /home/claude/site $R/site
cp /home/claude/work/*.py /home/claude/work/*.c $R/pipeline/; rm -f $R/pipeline/{hdr,names,look1,memb,comps,cand,lm}.py; cp /home/claude/work/test_js.mjs /home/claude/work/test_motion.mjs $R/pipeline/
cp /home/claude/tools/{serve,shot,app,ui,check}.mjs /home/claude/tools/*.sh $R/tools/ 2>/dev/null
cp /home/claude/dl/ex/common/LICENSE.txt $R/licenses/MHR-Apache-2.0.txt
