with open('app/assets/js/services.js', 'r') as f:
    content = f.read()

start_marker = "    // 3. PROJECTS SERVICE (LOCAL STORAGE BACKED REST TARGET: /api/v1/projects)"
end_marker = "    // 4. TASKS SERVICE (LOCAL STORAGE BACKED REST TARGET: /api/v1/tasks)"

start_idx = content.find(start_marker)
end_idx = content.find(end_marker)

if start_idx == -1 or end_idx == -1:
    print("Markers not found")
    exit(1)

new_projects_block = """    // 3. PROJECTS SERVICE (FIRESTORE BACKED WITH LOCAL STORAGE FALLBACK)
    Projects: {
      STORAGE_KEY: 'verde_os_projects',

      _getStorage: function () {
        var raw = localStorage.getItem(this.STORAGE_KEY);
        if (!raw) {
          var initialSeed = (window.VerdeMockData && window.VerdeMockData.projects) ? window.VerdeMockData.projects : [
            { id: 'PRJ-001', name: 'Cabo Travels Website', client: 'Cabo Travels', category: 'Website Development', progress: 65, status: 'Active', priority: 'High', dueDate: '2026-08-30', budget: 45000, team: ['SH', 'MI'], createdAt: '2026-07-01T10:00:00Z', updatedAt: '2026-07-28T14:30:00Z' },
            { id: 'PRJ-002', name: 'GreenLeaf Branding', client: 'GreenLeaf', category: 'Brand Development', progress: 30, status: 'Active', priority: 'Medium', dueDate: '2026-09-15', budget: 28000, team: ['NH'], createdAt: '2026-07-05T09:00:00Z', updatedAt: '2026-07-25T11:20:00Z' },
            { id: 'PRJ-003', name: 'BlueWave CRM Portal', client: 'BlueWave Tech', category: 'ERP Development', progress: 85, status: 'At Risk', priority: 'Critical', dueDate: '2026-08-05', budget: 62000, team: ['SH', 'NH', 'MI'], createdAt: '2026-06-15T12:00:00Z', updatedAt: '2026-07-29T16:45:00Z' },
            { id: 'PRJ-004', name: 'Vertex Systems API', client: 'Vertex Systems', category: 'Infrastructure API', progress: 100, status: 'Completed', priority: 'High', dueDate: '2026-07-25', budget: 34000, team: ['MI'], createdAt: '2026-05-10T08:00:00Z', updatedAt: '2026-07-25T17:00:00Z' }
          ];
          localStorage.setItem(this.STORAGE_KEY, JSON.stringify(initialSeed));
          return initialSeed;
        }
        try { return JSON.parse(raw); } catch (e) { return []; }
      },

      _saveStorage: function (list) {
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(list));
      },
      
      _syncLocalUpdate: function(id, updateFn) {
        var list = this._getStorage();
        var match = null;
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === id) {
            updateFn(list[i]);
            match = list[i];
            break;
          }
        }
        this._saveStorage(list);
        return match;
      },

      getProjects: function (options) {
        var self = this;
        options = options || {};
        var fallbackFn = function() {
          var list = self._getStorage();
          var filtered = list.filter(function (p) {
            if (p.isDeleted) return false;
            if (p.isArchived && !options.includeArchived) return false;
            return true;
          });
          var sorted = filtered.sort(function (a, b) {
            var tA = new Date(a.createdAt || 0).getTime();
            var tB = new Date(b.createdAt || 0).getTime();
            return tB - tA;
          });
          return mockAsyncResponse(sorted);
        };

        if (window.verdeFirestore) {
          return window.verdeFirestore.collection('projects').get()
            .then(function(snapshot) {
              if (snapshot.empty) return fallbackFn();
              var list = [];
              snapshot.forEach(function(doc) { list.push(doc.data()); });
              var filtered = list.filter(function (p) {
                if (p.isDeleted) return false;
                if (p.isArchived && !options.includeArchived) return false;
                return true;
              });
              var sorted = filtered.sort(function (a, b) {
                var tA = new Date(a.createdAt || 0).getTime();
                var tB = new Date(b.createdAt || 0).getTime();
                return tB - tA;
              });
              return sorted;
            })
            .catch(function(err) {
              console.error("[VERDE OS] Firestore getProjects failed, falling back", err);
              return fallbackFn();
            });
        }
        return fallbackFn();
      },

      getProjectById: function (id) {
        var self = this;
        var fallbackFn = function() {
          var list = self._getStorage();
          var match = list.filter(function (p) { return p.id === id && !p.isDeleted; })[0];
          return mockAsyncResponse(match || null);
        };

        if (window.verdeFirestore) {
          return window.verdeFirestore.collection('projects').doc(id).get()
            .then(function(doc) {
              if (!doc.exists) return fallbackFn();
              var p = doc.data();
              if (p.isDeleted) return null;
              return p;
            })
            .catch(function(err) {
              console.error("[VERDE OS] Firestore getProjectById failed, falling back", err);
              return fallbackFn();
            });
        }
        return fallbackFn();
      },

      createProject: function (projectData) {
        var self = this;
        var now = new Date().toISOString();
        var newProj = {
          id: projectData.id || ('PRJ-' + Math.floor(1000 + Math.random() * 9000)),
          name: projectData.name || 'Untitled Project',
          client: projectData.client || 'Internal',
          category: projectData.category || 'Web Development',
          priority: projectData.priority || 'Medium',
          status: projectData.isDraft ? 'Draft' : (projectData.status || 'Active'),
          startDate: projectData.startDate || now.split('T')[0],
          dueDate: projectData.dueDate || '',
          budget: parseFloat(projectData.budget || 0),
          team: projectData.team || ['SH', 'MI'],
          deliverables: projectData.deliverables || '',
          notes: projectData.notes || '',
          progress: projectData.isDraft ? 0 : (projectData.progress || 0),
          isDraft: !!projectData.isDraft,
          milestones: projectData.milestones || [],
          activities: projectData.activities || [{ id: 'ACT-' + Date.now(), action: 'Project Created', details: 'Project initialized in VERDE OS.', date: now, user: 'Shahim' }],
          files: projectData.files || [],
          internalNotes: projectData.internalNotes || [],
          detailedTeam: projectData.detailedTeam || (projectData.team || ['SH', 'MI']).map(function(m) { return { id: m, role: 'Member', workload: 'Normal' }; }),
          createdAt: now,
          updatedAt: now
        };

        var syncLocal = function(proj) {
          var list = self._getStorage();
          list.unshift(proj);
          self._saveStorage(list);
          if (window.VerdeState) window.VerdeState.notify('projects', list);
          return mockAsyncResponse(proj);
        };

        if (window.verdeFirestore) {
          return window.VerdeFirebaseService.createDocument('projects', newProj, newProj.id)
            .then(function() { return syncLocal(newProj); })
            .catch(function(err) {
              console.error("[VERDE OS] Firestore createProject failed, falling back", err);
              return syncLocal(newProj);
            });
        }
        return syncLocal(newProj);
      },

      saveDraft: function (projectData) {
        projectData.isDraft = true;
        return this.createProject(projectData);
      },

      updateProject: function (id, updateData) {
        var self = this;
        
        var applyUpdate = function(proj) {
          var statusChanged = updateData.status && updateData.status !== proj.status;
          for (var k in updateData) {
            if (updateData.hasOwnProperty(k)) proj[k] = updateData[k];
          }
          if (statusChanged) {
            proj.activities = proj.activities || [];
            proj.activities.unshift({
              id: 'ACT-' + Date.now(),
              action: 'Status Changed',
              details: 'Project status changed to ' + updateData.status,
              date: new Date().toISOString(),
              user: 'Shahim'
            });
          }
          proj.updatedAt = new Date().toISOString();
        };

        var fallbackFn = function() {
          var updated = self._syncLocalUpdate(id, applyUpdate);
          return mockAsyncResponse(updated);
        };

        if (window.verdeFirestore) {
          return window.verdeFirestore.collection('projects').doc(id).get()
            .then(function(doc) {
              if (!doc.exists) return fallbackFn();
              var proj = doc.data();
              applyUpdate(proj);
              return window.VerdeFirebaseService.updateDocument('projects', id, proj).then(function() {
                self._syncLocalUpdate(id, applyUpdate); // keep synced
                return proj;
              });
            })
            .catch(function(err) {
              console.error("[VERDE OS] Firestore updateProject failed, falling back", err);
              return fallbackFn();
            });
        }
        return fallbackFn();
      },

      addActivity: function (id, action, details) {
        var self = this;
        var applyFn = function(proj) {
          proj.activities = proj.activities || [];
          proj.activities.unshift({
            id: 'ACT-' + Date.now(), action: action, details: details, date: new Date().toISOString(), user: 'Shahim'
          });
          proj.updatedAt = new Date().toISOString();
        };
        var fallbackFn = function() { return mockAsyncResponse(self._syncLocalUpdate(id, applyFn)); };

        if (window.verdeFirestore) {
          return window.verdeFirestore.collection('projects').doc(id).get().then(function(doc) {
            if (!doc.exists) return fallbackFn();
            var proj = doc.data();
            applyFn(proj);
            return window.VerdeFirebaseService.updateDocument('projects', id, proj).then(function() {
              self._syncLocalUpdate(id, applyFn);
              return proj;
            });
          }).catch(function(err) { return fallbackFn(); });
        }
        return fallbackFn();
      },

      addMilestone: function(id, milestoneData) {
        var self = this;
        var newMs = {
          id: 'MS-' + Date.now(),
          title: milestoneData.title,
          description: milestoneData.description || '',
          assignee: milestoneData.assignee || 'Unassigned',
          dueDate: milestoneData.dueDate || '',
          status: milestoneData.status || 'Pending',
          completionPct: milestoneData.completionPct || 0
        };
        var applyFn = function(proj) {
          proj.milestones = proj.milestones || [];
          proj.milestones.push(newMs);
          proj.activities = proj.activities || [];
          proj.activities.unshift({ id: 'ACT-' + Date.now(), action: 'Milestone Added', details: 'Added milestone: ' + newMs.title, date: new Date().toISOString(), user: 'Shahim' });
          proj.updatedAt = new Date().toISOString();
        };
        var fallbackFn = function() { return mockAsyncResponse(self._syncLocalUpdate(id, applyFn)); };

        if (window.verdeFirestore) {
          return window.verdeFirestore.collection('projects').doc(id).get().then(function(doc) {
            if (!doc.exists) return fallbackFn();
            var proj = doc.data();
            applyFn(proj);
            return window.VerdeFirebaseService.updateDocument('projects', id, proj).then(function() {
              self._syncLocalUpdate(id, applyFn); return proj;
            });
          }).catch(function(err) { return fallbackFn(); });
        }
        return fallbackFn();
      },
      
      updateMilestone: function(id, milestoneId, data) {
        var self = this;
        var applyFn = function(proj) {
          proj.milestones = proj.milestones || [];
          var statusChanged = false;
          var title = '';
          for (var m = 0; m < proj.milestones.length; m++) {
            if (proj.milestones[m].id === milestoneId) {
              title = proj.milestones[m].title;
              statusChanged = data.status && data.status !== proj.milestones[m].status;
              for (var k in data) {
                if (data.hasOwnProperty(k)) proj.milestones[m][k] = data[k];
              }
              if (statusChanged && data.status === 'Completed') {
                proj.activities = proj.activities || [];
                proj.activities.unshift({ id: 'ACT-' + Date.now(), action: 'Milestone Completed', details: 'Completed milestone: ' + title, date: new Date().toISOString(), user: 'Shahim' });
              }
              break;
            }
          }
          proj.updatedAt = new Date().toISOString();
        };
        var fallbackFn = function() { return mockAsyncResponse(self._syncLocalUpdate(id, applyFn)); };

        if (window.verdeFirestore) {
          return window.verdeFirestore.collection('projects').doc(id).get().then(function(doc) {
            if (!doc.exists) return fallbackFn();
            var proj = doc.data();
            applyFn(proj);
            return window.VerdeFirebaseService.updateDocument('projects', id, proj).then(function() {
              self._syncLocalUpdate(id, applyFn); return proj;
            });
          }).catch(function(err) { return fallbackFn(); });
        }
        return fallbackFn();
      },

      deleteMilestone: function(id, milestoneId) {
        var self = this;
        var applyFn = function(proj) {
          proj.milestones = (proj.milestones || []).filter(function(m) { return m.id !== milestoneId; });
          proj.updatedAt = new Date().toISOString();
        };
        var fallbackFn = function() { return mockAsyncResponse(self._syncLocalUpdate(id, applyFn)); };

        if (window.verdeFirestore) {
          return window.verdeFirestore.collection('projects').doc(id).get().then(function(doc) {
            if (!doc.exists) return fallbackFn();
            var proj = doc.data();
            applyFn(proj);
            return window.VerdeFirebaseService.updateDocument('projects', id, proj).then(function() {
              self._syncLocalUpdate(id, applyFn); return proj;
            });
          }).catch(function(err) { return fallbackFn(); });
        }
        return fallbackFn();
      },

      addNote: function(id, text) {
        var self = this;
        var applyFn = function(proj) {
          proj.internalNotes = proj.internalNotes || [];
          proj.internalNotes.push({ id: 'NOTE-' + Date.now(), text: text, date: new Date().toISOString(), author: 'Shahim' });
          proj.activities = proj.activities || [];
          proj.activities.unshift({ id: 'ACT-' + Date.now(), action: 'Note Added', details: 'Added an internal note.', date: new Date().toISOString(), user: 'Shahim' });
          proj.updatedAt = new Date().toISOString();
        };
        var fallbackFn = function() { return mockAsyncResponse(self._syncLocalUpdate(id, applyFn)); };

        if (window.verdeFirestore) {
          return window.verdeFirestore.collection('projects').doc(id).get().then(function(doc) {
            if (!doc.exists) return fallbackFn();
            var proj = doc.data();
            applyFn(proj);
            return window.VerdeFirebaseService.updateDocument('projects', id, proj).then(function() {
              self._syncLocalUpdate(id, applyFn); return proj;
            });
          }).catch(function(err) { return fallbackFn(); });
        }
        return fallbackFn();
      },

      deleteNote: function(id, noteId) {
        var self = this;
        var applyFn = function(proj) {
          proj.internalNotes = (proj.internalNotes || []).filter(function(n) { return n.id !== noteId; });
          proj.updatedAt = new Date().toISOString();
        };
        var fallbackFn = function() { return mockAsyncResponse(self._syncLocalUpdate(id, applyFn)); };

        if (window.verdeFirestore) {
          return window.verdeFirestore.collection('projects').doc(id).get().then(function(doc) {
            if (!doc.exists) return fallbackFn();
            var proj = doc.data();
            applyFn(proj);
            return window.VerdeFirebaseService.updateDocument('projects', id, proj).then(function() {
              self._syncLocalUpdate(id, applyFn); return proj;
            });
          }).catch(function(err) { return fallbackFn(); });
        }
        return fallbackFn();
      },

      addFile: function(id, fileData) {
        var self = this;
        var newFile = {
          id: 'FILE-' + Date.now(),
          name: fileData.name,
          size: fileData.size,
          date: new Date().toISOString(),
          uploader: 'Shahim'
        };
        var applyFn = function(proj) {
          proj.files = proj.files || [];
          proj.files.push(newFile);
          proj.activities = proj.activities || [];
          proj.activities.unshift({ id: 'ACT-' + Date.now(), action: 'File Uploaded', details: 'Uploaded file: ' + newFile.name, date: new Date().toISOString(), user: 'Shahim' });
          proj.updatedAt = new Date().toISOString();
        };
        var fallbackFn = function() { return mockAsyncResponse(self._syncLocalUpdate(id, applyFn)); };

        if (window.verdeFirestore) {
          return window.verdeFirestore.collection('projects').doc(id).get().then(function(doc) {
            if (!doc.exists) return fallbackFn();
            var proj = doc.data();
            applyFn(proj);
            return window.VerdeFirebaseService.updateDocument('projects', id, proj).then(function() {
              self._syncLocalUpdate(id, applyFn); return proj;
            });
          }).catch(function(err) { return fallbackFn(); });
        }
        return fallbackFn();
      },
      
      deleteFile: function(id, fileId) {
        var self = this;
        var applyFn = function(proj) {
          proj.files = (proj.files || []).filter(function(f) { return f.id !== fileId; });
          proj.updatedAt = new Date().toISOString();
        };
        var fallbackFn = function() { return mockAsyncResponse(self._syncLocalUpdate(id, applyFn)); };

        if (window.verdeFirestore) {
          return window.verdeFirestore.collection('projects').doc(id).get().then(function(doc) {
            if (!doc.exists) return fallbackFn();
            var proj = doc.data();
            applyFn(proj);
            return window.VerdeFirebaseService.updateDocument('projects', id, proj).then(function() {
              self._syncLocalUpdate(id, applyFn); return proj;
            });
          }).catch(function(err) { return fallbackFn(); });
        }
        return fallbackFn();
      },

      deleteProject: function (id, permanent) {
        var self = this;
        var fallbackFn = function() {
          var list = self._getStorage();
          if (permanent) {
            list = list.filter(function (p) { return p.id !== id; });
          } else {
            for (var i = 0; i < list.length; i++) {
              if (list[i].id === id) {
                list[i].isDeleted = true;
                list[i].updatedAt = new Date().toISOString();
                break;
              }
            }
          }
          self._saveStorage(list);
          return mockAsyncResponse({ success: true });
        };

        if (window.verdeFirestore) {
          if (permanent) {
            return window.VerdeFirebaseService.deleteDocument('projects', id).then(function() {
              return fallbackFn();
            }).catch(function(err) { return fallbackFn(); });
          } else {
            return window.VerdeFirebaseService.updateDocument('projects', id, { isDeleted: true, updatedAt: new Date().toISOString() }).then(function() {
              return fallbackFn();
            }).catch(function(err) { return fallbackFn(); });
          }
        }
        return fallbackFn();
      },

      archiveProject: function (id) {
        return this.updateProject(id, { isArchived: true, status: 'Archived' });
      },

      restoreProject: function (id) {
        return this.updateProject(id, { isArchived: false, status: 'Active' });
      }
    },
"""

new_content = content[:start_idx] + new_projects_block + "\n" + content[end_idx:]

with open('app/assets/js/services.js', 'w') as f:
    f.write(new_content)

print("Replaced Projects block successfully.")
