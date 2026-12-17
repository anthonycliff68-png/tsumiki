import { Alert } from 'react-native';
import { NO, NoteSheet, Notes, springNext } from '@/frost/ui';
import { TabEnter, useFrost } from '@/frost/store';
import { useAuth } from '@/lib/auth';
import { useDeleteFolder, useDeleteNote, useNoteFolders, useNotes, useSaveNote } from '@/lib/api';
import { openBrainDump, useIsPro } from '@/lib/pro';
import { bodyToParts, dayHeading, partsToBody, type NotePart } from '@/lib/notes';

type FNote = { id: string; title: string; parts: NotePart[]; day: string; folderId: string | null };
const FAIL = { title: "Couldn't save that. Try again.", sub: 'Nothing changed' };

export default function NotesScreen() {
  const f = useFrost();
  const userId = useAuth().session?.user.id;
  const notes: FNote[] = (useNotes(userId).data ?? []).map((n) => ({
    id: n.id, title: n.title, parts: bodyToParts(n.body), day: dayHeading(n.createdAt), folderId: n.folderId,
  }));
  const folderRows = useNoteFolders(userId).data ?? [];
  const folders = folderRows.map((x) => [x.name, notes.filter((n) => n.folderId === x.id).length]);
  const isPro = useIsPro();
  const save = useSaveNote(userId), del = useDeleteNote(), delFolder = useDeleteFolder();

  const remove = (x: FNote) => {
    springNext();
    del.mutate(x.id, { onError: () => f.setToast(FAIL) });
    f.setSheet(null);
    f.setToast({ title: `Deleted ${x.title}`, sub: 'Removed from your notes' });
  };
  const open = (x: FNote | null) => f.setSheet(
    <NoteSheet key={x?.id ?? 'new'} note={x} onClose={() => f.setSheet(null)}
      onDelete={() => x && Alert.alert(`Delete "${x.title}"?`, "This note is gone for good. This can't be undone.", [NO, { text: 'Delete', style: 'destructive' as const, onPress: () => remove(x) }])}
      onSave={(n: FNote) => {
        save.mutate({ id: x?.id, title: n.title, body: partsToBody(n.parts), folderId: x?.folderId ?? null }, {
          onSuccess: () => f.setToast({ title: `Saved ${n.title}`, sub: 'In your notes' }),
          onError: () => f.setToast(FAIL),
        });
        f.setSheet(null);
      }} />,
  );

  return (
    <TabEnter>
      <Notes notes={notes} folders={folders} onOpen={open} onDump={() => openBrainDump(isPro)}
        onDelete={remove}
        onDeleteFolder={(name: string, count: number) => {
          const id = folderRows.find((x) => x.name === name)?.id;
          if (!id) return;
          springNext();
          delFolder.mutate(id, { onError: () => f.setToast(FAIL) });
          f.setToast({ title: `Deleted the ${name} folder`, sub: count ? `Its ${count} note${count === 1 ? ' is' : 's are'} still in your notes` : 'It was empty' });
        }} />
    </TabEnter>
  );
}
