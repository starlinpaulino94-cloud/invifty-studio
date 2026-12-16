#!/bin/bash
# uso: mezclar.sh voz.mp3 fx.wav musica.mp3 inicio duracion ganancia_db salida.wav
VO=$1; FX=$2; MU=$3; S=$4; D=$5; G=$6; OUT=$7; FO=$(python3 -c "print($D-2.8)")
ffmpeg -y -loglevel error -i "$VO" -i "$FX" -i "$MU" -filter_complex "
[0:a]apad=whole_dur=$D,atrim=0:$D,aformat=sample_rates=44100:channel_layouts=stereo,asplit=2[voz][key];
[1:a]atrim=0:$D,aformat=sample_rates=44100:channel_layouts=stereo,volume=0.30[fx];
[2:a]atrim=start=$S:end=$(python3 -c "print($S+$D)"),asetpts=PTS-STARTPTS,aformat=sample_rates=44100:channel_layouts=stereo,volume=${G}dB,afade=t=in:st=0:d=1.4,afade=t=out:st=$FO:d=2.8[mu];
[mu][key]sidechaincompress=threshold=0.04:ratio=4:attack=25:release=450:makeup=1[mud];
[voz][fx][mud]amix=inputs=3:duration=first:normalize=0,loudnorm=I=-15:TP=-1.5:LRA=9[m]" -map "[m]" -ar 44100 -ac 2 "$OUT"
