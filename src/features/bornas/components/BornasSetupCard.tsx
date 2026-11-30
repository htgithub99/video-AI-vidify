import type { FC } from "react";
import { Captions, Clock, Film, Mic, Monitor, PauseCircle, Play, Plus, Radio, Rocket, RotateCcw, Smartphone, Sparkles, Trash2 } from "lucide-react";
import { Button } from "../../../components/ui/Button.js";
import { StudioDeleteConfirm, useStudioDeleteConfirm } from "../../../components/common/StudioDeleteConfirm.js";
import { StudioCard, StudioFieldset, StudioInput } from "../../../components/ui/Studio.js";
import { MOTION_VOICE_CHANNEL_TEXT } from "../../../constants/motionVoice.js";
import { MOTION_LANGUAGES, MOTION_LANGUAGE_CODES } from "../../../constants/motionLanguages/index.js";
import { cn } from "../../../lib/utils.js";
import { ActionBtn, MotionPickButton, MotionStatCard, StepHeader, StopBtn } from "../../motion/components/MotionControls.js";
import { MotionNoticeHint } from "../../motion/components/MotionNoticeHint.js";
import { MotionSettingsGroup } from "../../motion/components/MotionSettingsGroup.js";
import { MOTION_NOTICE_IDS } from "../../motion/constants/motionNotices.js";
import { ReupSelect, ReupTextArea, ReupTextField, ReupToggle, reupClock } from "../../reup/components/ReupControls.js";
import { REUP_STYLES as S } from "../../reup/constants/reupStyles.js";
import { BORNAS_ASPECTS, BORNAS_COUNTS, BORNAS_GENRES, BORNAS_LENGTHS, BORNAS_MUSIC_CHOICES, BORNAS_QUALITIES, BORNAS_STATE, BORNAS_STEPS, BORNAS_TOPICS } from "../constants/bornasConfig.js";
import { BORNAS_STYLES as B } from "../constants/bornasStyles.js";
import type { BornasStudio } from "../hooks/useBornasStudio.js";
import type { BornasAspect, BornasGenre, BornasLanguage, BornasMusicChoice, BornasQuality, BornasTopic } from "../types/bornas.js";
export const BornasSetupCard: FC<{ studio: BornasStudio; ui: "vi" | "en" }> = ({ studio, ui }) => {
  const { text, channel, channels, patchChannel, sample, job, running, queue } = studio;
  const voiceText = MOTION_VOICE_CHANNEL_TEXT[ui];
  const locked = running || studio.busy;
  const confirmDel = useStudioDeleteConfirm();
  const runningStep = job && BORNAS_STEPS.find((id) => job.steps[id].status === "running");
  if (!channel) return null;
  const doneChannelIds = useMemoIds(channels, studio.results, queue?.doneIds);
  const remainingCount = channels.filter((c) => !doneChannelIds.includes(c.id)).length;
  const queueCurName = channels.find((c) => c.id === (queue?.currentChannelId || job?.channel.id))?.name || channel.name;
  const queueNextNames = channels
    .filter((c) => c.id !== (queue?.currentChannelId || job?.channel.id) && !(queue?.doneIds || []).includes(c.id))
    .map((c) => c.name)
    .join(", ");
  const notices = [
    { id: "saved", tone: MOTION_NOTICE_IDS.INFO, text: text.CHANNEL_SAVED, show: true },
    { id: "source", tone: MOTION_NOTICE_IDS.INFO, text: text.SOURCE_HINT(channel.name, channel.count), show: true },
  ];
  return (
    <StudioCard className={S.CARD}>
      <StepHeader
        n="01"
        icon={Radio}
        title={text.SETUP}
        hint={<MotionNoticeHint notices={notices} />}
        right={
          <>
            <Button variant="unstyled" className={cn(B.CHANNEL_BUTTON, B.CHANNEL_DELETE)} disabled={locked} onClick={() => confirmDel.ask({ names: [channel.name], message: text.CHANNEL_DELETE_CONFIRM(channel.name), run: () => studio.removeChannel(channel.id) })}>
              <Trash2 className={S.ICON} />
              <span>{text.CHANNEL_DELETE}</span>
            </Button>
            <MotionPickButton label={text.PICK_FILE} icon={Film} loading={studio.picking} disabled={locked} onClick={() => void studio.pickSource()} className={S.LINK_BUTTON} />
          </>
        }
      />
      <div className={S.BODY}>
        <div className={B.CHANNEL_BAR}>
          {channels.map((c) => {
            const isDone = doneChannelIds.includes(c.id);
            const isRunningThis = running && job?.channel.id === c.id;
            return (
              <Button key={c.id} variant={c.id === channel.id ? B.CHANNEL_ON_VARIANT : "ghost"} disabled={locked} title={c.name} className={cn(B.CHANNEL_BUTTON, c.id === channel.id ? B.CHANNEL_ON : B.CHANNEL_OFF)} onClick={() => studio.selectChannel(c.id)}>
                <Radio className={S.ICON} />
                <span>{c.name}</span>
                {isRunningThis ? <span className={B.QUEUE_DOT} /> : isDone ? <span className={B.CHANNEL_DONE_DOT} /> : queue?.active ? <span className={B.CHANNEL_WAIT_DOT} /> : null}
              </Button>
            );
          })}
          <Button variant="unstyled" disabled={locked} className={cn(B.CHANNEL_BUTTON, B.CHANNEL_ADD)} onClick={studio.addChannel}>
            <Plus className={S.ICON} />
            <span>{text.CHANNEL_ADD}</span>
          </Button>
        </div>
        {queue?.active && (
          <div className={B.QUEUE_BAR}>
            <span className="inline-flex items-center gap-2">
              <span className={B.QUEUE_DOT} />
              <span>{text.QUEUE_BANNER((queue.doneIds || []).length, channels.length, queueCurName, queueNextNames)}</span>
            </span>
          </div>
        )}
        <StudioInput className={S.INPUT} value={studio.sourcePath} placeholder={text.PATH_PLACEHOLDER} disabled={locked} onChange={(e) => studio.setSourcePath(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void studio.loadSource(e.currentTarget.value)} onBlur={(e) => e.target.value.trim() !== sample?.path && void studio.loadSource(e.target.value)} />
        <div className={S.STATS}>
          <MotionStatCard icon={Clock} iconClassName={S.STAT_ICON_A} label={text.STAT_LENGTH}>
            {sample ? reupClock(sample.duration) : text.STAT_EMPTY_LENGTH}
          </MotionStatCard>
          <MotionStatCard icon={Monitor} iconClassName={S.STAT_ICON_B} label={text.STAT_SIZE}>
            {sample ? `${sample.width}×${sample.height}` : text.STAT_EMPTY_SIZE}
          </MotionStatCard>
        </div>
        <StudioFieldset disabled={locked} className={S.GROUPS}>
          <MotionSettingsGroup title={text.GROUP_CHANNEL}>
            <ReupTextField label={text.CHANNEL_NAME} value={channel.name} maxLength={80} onChange={(name) => patchChannel({ name })} />
            <ReupSelect<BornasLanguage> label={text.LANGUAGE} value={channel.language} options={MOTION_LANGUAGE_CODES.map((value) => ({ value, label: MOTION_LANGUAGES[value].label[ui] }))} onChange={(language) => patchChannel({ language })} />
            <ReupSelect<number> label={text.LENGTH} value={channel.seconds} options={BORNAS_LENGTHS.map((value) => ({ value, label: text.MINUTES(value / 60) }))} onChange={(seconds) => patchChannel({ seconds })} />
            <ReupSelect<number> label={text.COUNT} value={channel.count} options={BORNAS_COUNTS.map((value) => ({ value, label: text.COUNT_VALUE(value) }))} onChange={(count) => patchChannel({ count })} />
            <ReupSelect<BornasAspect> label={text.ASPECT} value={channel.aspect || "16:9"} options={BORNAS_ASPECTS.map((value) => ({ value, label: text.ASPECTS[value] }))} onChange={(aspect) => patchChannel({ aspect })} />
            <ReupSelect<BornasQuality> label={text.QUALITY} value={channel.quality || "draft"} options={BORNAS_QUALITIES.map((value) => ({ value, label: text.QUALITIES[value] }))} onChange={(quality) => patchChannel({ quality })} />
            <ReupToggle label={text.REVIEW} icon={PauseCircle} checked={channel.review} on={text.REVIEW_ON} off={text.REVIEW_OFF} onChange={(review) => patchChannel({ review })} />
            <ReupToggle label={text.AUTO_RENDER} icon={Film} checked={channel.autoRender !== false} on={text.AUTO_RENDER_ON} off={text.AUTO_RENDER_OFF} onChange={(autoRender) => patchChannel({ autoRender })} />
            <ReupToggle label={text.SHORT_MAKE} icon={Smartphone} checked={channel.short !== false} on={text.SHORT_ON} off={text.SHORT_OFF} onChange={(short) => patchChannel({ short })} />
            <ReupToggle label={text.SUBTITLES_MODE} icon={Captions} checked={channel.subtitles !== false} on={text.SUBTITLES_ON} off={text.SUBTITLES_OFF} onChange={(subtitles) => patchChannel({ subtitles })} />
          </MotionSettingsGroup>
          <MotionSettingsGroup title={text.GROUP_CONTENT}>
            <ReupSelect<BornasTopic> label={text.TOPIC} title={text.TOPIC_HINT} value={channel.topic} options={BORNAS_TOPICS.map((value) => ({ value, label: text.TOPICS[value] }))} onChange={(topic) => patchChannel({ topic })} />
            <ReupSelect<BornasGenre> label={text.GENRE} title={text.GENRE_HINT} value={channel.genre} options={BORNAS_GENRES.map((value) => ({ value, label: text.GENRES[value] }))} onChange={(genre) => patchChannel({ genre })} />
            <ReupTextArea label={text.DONE(channel.done.length)} placeholder={text.DONE_HINT} value={channel.done.join(BORNAS_STATE.DONE_JOIN)} onChange={(value) => patchChannel({ done: value.split(BORNAS_STATE.DONE_SPLIT).map((item) => item.trim()).filter(Boolean) })} />
          </MotionSettingsGroup>
          <MotionSettingsGroup title={text.GROUP_AUDIO}>
            <ReupToggle label={text.VOICE_MAKE} icon={Mic} checked={channel.voiceEnabled !== false} on={text.VOICE_ON} off={text.VOICE_OFF} onChange={(voiceEnabled) => patchChannel({ voiceEnabled })} />
            {channel.voiceEnabled !== false && <ReupSelect<string> label={text.VOICE} title={voiceText.CHANNELS_HINT} value={channel.voiceChannel} options={[{ value: "", label: voiceText.NO_CHANNEL }, ...studio.voiceChannels.channels.map((c) => ({ value: c.id, label: c.name }))]} onChange={(voiceChannel) => patchChannel({ voiceChannel })} />}
            <ReupSelect<BornasMusicChoice> label={text.MUSIC} title={text.MUSIC_HINT} value={channel.music} options={BORNAS_MUSIC_CHOICES.map((value) => ({ value, label: text.MUSIC_CHOICES[value] }))} onChange={(music) => patchChannel({ music })} />
            <ReupToggle label={text.SFX_MAKE} icon={Sparkles} checked={channel.sfxEnabled !== false} on={text.SFX_ON} off={text.SFX_OFF} onChange={(sfxEnabled) => patchChannel({ sfxEnabled })} />
          </MotionSettingsGroup>
        </StudioFieldset>
        <div className={S.ACTIONS}>
          {running ? (
            <div className={S.ACTIONS_BUSY}>
              <ActionBtn busy icon={Rocket} onClick={() => undefined}>
                {(runningStep && text.STEPS[runningStep]) || text.RUNNING}
              </ActionBtn>
              <StopBtn onClick={() => void studio.cancel()} label={text.CANCEL} stopping={studio.busy} />
            </div>
          ) : (
            <>
              {job && (
                <ActionBtn variant="secondary" icon={RotateCcw} onClick={studio.newJob} disabled={studio.busy}>
                  {text.NEW_JOB}
                </ActionBtn>
              )}
              {studio.resumeStep && (
                <ActionBtn icon={Play} onClick={() => void studio.resume()} disabled={studio.busy} title={text.RESUME_HINT}>
                  {text.RESUME}
                </ActionBtn>
              )}
              {channels.length > 1 && remainingCount > 0 && remainingCount < channels.length && (
                <ActionBtn icon={Rocket} onClick={() => studio.startRemaining(doneChannelIds)} disabled={!sample || studio.busy} variant="primary">
                  {text.START_REMAINING(remainingCount)}
                </ActionBtn>
              )}
              {channels.length > 1 && (
                <ActionBtn icon={Rocket} onClick={studio.startAll} disabled={!sample || studio.busy} variant={remainingCount > 0 && remainingCount < channels.length ? "secondary" : "primary"}>
                  {text.START_ALL(channels.length)}
                </ActionBtn>
              )}
              <ActionBtn icon={Rocket} onClick={studio.start} disabled={!sample || studio.busy} className={S.ACTION_WIDE} variant={channels.length > 1 || studio.resumeStep ? "secondary" : "primary"}>
                {text.START}
              </ActionBtn>
            </>
          )}
        </div>
      </div>
      <StudioDeleteConfirm request={confirmDel.request} onClose={confirmDel.close} lang={ui} />
    </StudioCard>
  );
};
const useMemoIds = (channels: { id: string }[], results: { channelId: string; status: string }[], queueDone?: string[]): string[] => {
  const fromQueue = Array.isArray(queueDone) && queueDone.length ? queueDone : [];
  const fromResults = results.filter((r) => r.status === "done" || r.status === "waiting").map((r) => r.channelId);
  return channels.map((c) => c.id).filter((id) => fromQueue.includes(id) || fromResults.includes(id));
};
