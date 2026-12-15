import { describe, expect, it } from 'vitest';
import { crossReferenceIssues, DialogueRunner, dialogueSchema, questSchema, wireQuestIntoDialogue } from '../src';
import { newSession } from './helpers';

describe('création : brancher une quête dans un dialogue', () => {
  it('propose, démarre, rappelle puis valide la quête par le rapport', async () => {
    const session = await newSession();
    const pack = session.pack;
    const quest = questSchema.parse({
      id: 'radioactivite', version: '1.0.0', title: 'Le noyau instable', summary: 'Un noyau peut se transformer.', giver: 'leo', curriculum: [],
      objectives: [
        { id: 'lire', description: 'Lire la fiche.', trigger: { kind: 'flag', flag: 'fiche-lue' } },
        { id: 'rapport', description: 'Expliquer à Léo.' },
      ],
      rewards: { xp: 50 },
    });
    pack.quests[quest.id] = quest;
    const d = wireQuestIntoDialogue(pack.dialogues.leo!, quest, 'Léo');
    expect(dialogueSchema.safeParse(d).success).toBe(true);
    pack.dialogues.leo = d;
    expect(crossReferenceIssues(pack)).toEqual([]);

    // Relancer remplace sans dupliquer.
    const again = wireQuestIntoDialogue(d, quest, 'Léo');
    expect(again.entries).toHaveLength(d.entries.length);

    let view = new DialogueRunner(session, d).start()!;
    expect(view.nodeId).toBe('radioactivite-proposition');
    expect(new DialogueRunner(session, d).start()!.choices[0]!.choice.text).toBe("J'accepte !");
    const runner = new DialogueRunner(session, d);
    runner.start();
    runner.choose(0);
    expect(session.state.quests.radioactivite?.status).toBe('active');

    view = new DialogueRunner(session, d).start()!;
    expect(view.nodeId).toBe('radioactivite-en-cours');

    session.setFlag('fiche-lue');
    const report = new DialogueRunner(session, d);
    expect(report.start()!.nodeId).toBe('radioactivite-rapport');
    report.choose(0);
    expect(session.state.quests.radioactivite?.status).toBe('completed');
  });
});
