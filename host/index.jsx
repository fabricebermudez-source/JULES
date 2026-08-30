#target premierepro

/**
 * ExtendScript host functions for Premiere Pro Auto SFX Generator
 */

var PProHost = {
    /**
     * Returns details about the active sequence
     */
    getActiveSequenceInfo: function() {
        if (!app.project.activeSequence) {
            return JSON.stringify({ error: "No active sequence found." });
        }
        var seq = app.project.activeSequence;
        return JSON.stringify({
            id: seq.sequenceID,
            name: seq.name,
            duration: seq.end,
            audioTrackCount: seq.audioTracks.numTracks
        });
    },

    /**
     * Import audio file into Premiere project and place onto targeted audio track
     */
    insertAudioFile: function(filePath, startTimeInSeconds, targetTrackIndex) {
        if (!app.project.activeSequence) {
            return JSON.stringify({ success: false, reason: "No active sequence" });
        }

        var seq = app.project.activeSequence;
        var fileToImport = [filePath];

        // Import file into project bin
        app.project.importFiles(fileToImport, true, app.project.getInsertionBin(), false);

        // Find the imported project item
        var targetItem = null;
        for (var i = 0; i < app.project.rootItem.children.numItems; i++) {
            var item = app.project.rootItem.children[i];
            if (item.getMediaPath() === filePath) {
                targetItem = item;
                break;
            }
        }

        if (!targetItem) {
            return JSON.stringify({ success: false, reason: "Imported file item not found" });
        }

        // Ensure target audio track exists, create if needed
        while (seq.audioTracks.numTracks <= targetTrackIndex) {
            seq.audioTracks.add();
        }

        var track = seq.audioTracks[targetTrackIndex];
        track.insertClip(targetItem, startTimeInSeconds);

        return JSON.stringify({
            success: true,
            filePath: filePath,
            trackIndex: targetTrackIndex,
            startTime: startTimeInSeconds
        });
    }
};
