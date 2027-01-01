# all.sh OUT_FOLDER : step 5 from start to end for both men (about 7 minutes): dressed, thinned, baked, packed into public/surf
cd "$(dirname "$0")"; O="$1"; B="/c/Program Files/Blender Foundation/Blender 5.3/blender.exe"; R="$(cd ../.. && pwd -W)"; F='error\|line \|Trace\|^dressed\|sculpted\|^bake\|^packed\|^parts'
run() { timeout 420 "$B" --background "$@" < /dev/null 2>&1 | grep -i "$F" | grep -v "vulkan\|velocity" | cut -c1-200; }
[ "${2:-}" = bake ] || { run "$O/step1.blend" --python step2.py -- "$O" all camo & run "$O/step1.blend" --python step2.py -- "$O" all camoblack & wait; }      # (all.sh OUT bake: they are dressed already; a third word, light or black, does only that one)
run "$O/step2.blend" --python light1.py -- "$O" light & run "$O/step2black.blend" --python light1.py -- "$O" black & wait
for n in ${3:-light black}; do s=step2; [ $n = black ] && s=step2black; node thin.mjs "$O/$n" 1 | cut -c1-900; run "$O/$s.blend" --python bake.py -- "$O" 2048 $n; run --factory-startup --python pack.py -- "$O" "$R/public" $n; done
node armpit.mjs "$R/public/surf/op.bin" "$R/public/surf/opb.bin"      # (the hollow under the arms)
node sleeves.mjs "$R/public/surf/op.bin" "$R/public/surf/opb.bin"      # (the sleeves down to the wrist)
