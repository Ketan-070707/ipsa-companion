# Roadmap

The implementation status is tracked in [project state](docs/collaboration/PROJECT_STATE.md).

1. Validate the import mapping against an authorized, anonymized school export. Investigate authenticated sync only after explicit API access and an approved scope are available.
2. Test standalone iOS and Android installation, storage eviction, accessibility with screen readers and native notifications on hardware.
3. Explore encrypted, conflict-aware device sync with explicit opt-in. Preserve manual export and restore.
4. Integrate with a published AeroStudy session contract and test a real Noor client. Evaluate authenticated Google and Microsoft calendar adapters.
5. Consider optional cloud AI only with informed consent, request cost controls and a monthly cap. The current build makes no paid calls.
6. Profile large transcripts and attachment-heavy stores. Consider separate IndexedDB stores and incremental history calculations.

There is no promise of official academic decisions, school credentials, background delivery on closed browsers or real-time transit data.
