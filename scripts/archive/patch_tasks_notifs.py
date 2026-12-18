import re

def patch_file():
    with open('app/assets/js/services.js', 'r', encoding='utf-8') as f:
        content = f.read()

    # 1. NOTIFICATIONS
    notif_repl = """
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

      getNotifications: function () {
        var self = this;
        var fallbackFn = function() { return mockAsyncResponse(self._getStorage()); };
        if (window.verdeFirestore) {
          return window.verdeFirestore.collection('notifications').get().then(function(snapshot) {
            if (snapshot.empty) return fallbackFn();
            var list = [];
            snapshot.forEach(function(doc) { list.push(doc.data()); });
            list.sort(function(a,b) { return new Date(b.createdAt||0) - new Date(a.createdAt||0); });
            return list;
          }).catch(function() { return fallbackFn(); });
        }
        return fallbackFn();
      },

      addNotification: function (title, desc) {
        var self = this;
        var now = new Date().toISOString();
        var newNotif = {
          id: 'NOTIF-' + Date.now(),
          title: title,
          desc: desc,
          read: false,
          createdAt: now
        };
        var fallbackFn = function() {
          var list = self._getStorage();
          list.unshift(newNotif);
          self._saveStorage(list);
          return mockAsyncResponse(newNotif);
        };
        if (window.verdeFirestore) {
          return window.VerdeFirebaseService.createDocument('notifications', newNotif, newNotif.id)
            .then(function() { return fallbackFn(); })
            .catch(function() { return fallbackFn(); });
        }
        return fallbackFn();
      },

      markAsRead: function (id) {
        var self = this;
        if (!id) {
          // Clear all
          var list = this._getStorage();
          list.forEach(function(n) { n.read = true; });
          this._saveStorage(list);
          return mockAsyncResponse({ success: true });
        }
        
        var applyFn = function(n) { n.read = true; n.updatedAt = new Date().toISOString(); };
        var fallbackFn = function() { return mockAsyncResponse(self._syncLocalUpdate(id, applyFn)); };
        
        if (window.verdeFirestore) {
          return window.verdeFirestore.collection('notifications').doc(id).get().then(function(doc) {
            if (!doc.exists) return fallbackFn();
            var n = doc.data();
            applyFn(n);
            return window.VerdeFirebaseService.updateDocument('notifications', id, n).then(function() {
              self._syncLocalUpdate(id, applyFn); return n;
            });
          }).catch(function() { return fallbackFn(); });
        }
        return fallbackFn();
      },
    """
    
    content = re.sub(
        r'getNotifications: function \(\) \{.*?(?=clearAll:)',
        notif_repl,
        content,
        flags=re.DOTALL
    )

    # 2. TASKS
    tasks_repl = """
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

      getTasks: function (options) {
        var self = this;
        options = options || {};
        var fallbackFn = function() {
          var list = self._getStorage();
          var filtered = list.filter(function (t) {
            if (t.isDeleted) return false;
            if (t.status === 'Archived' && !options.includeArchived) return false;
            return true;
          });
          var sorted = filtered.sort(function (a, b) {
            return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
          });
          return mockAsyncResponse(sorted);
        };

        if (window.verdeFirestore) {
          return window.verdeFirestore.collection('tasks').get().then(function(snapshot) {
            if (snapshot.empty) return fallbackFn();
            var list = [];
            snapshot.forEach(function(doc) { list.push(doc.data()); });
            var filtered = list.filter(function (t) {
              if (t.isDeleted) return false;
              if (t.status === 'Archived' && !options.includeArchived) return false;
              return true;
            });
            return filtered.sort(function (a, b) { return new Date(b.createdAt || 0) - new Date(a.createdAt || 0); });
          }).catch(function() { return fallbackFn(); });
        }
        return fallbackFn();
      },

      getTaskById: function (id) {
        var self = this;
        var fallbackFn = function() {
          var list = self._getStorage();
          var match = list.filter(function (t) { return t.id === id && !t.isDeleted; })[0];
          return mockAsyncResponse(match || null);
        };
        if (window.verdeFirestore) {
          return window.verdeFirestore.collection('tasks').doc(id).get().then(function(doc) {
            if (!doc.exists) return fallbackFn();
            var p = doc.data();
            if (p.isDeleted) return null;
            return p;
          }).catch(function() { return fallbackFn(); });
        }
        return fallbackFn();
      },

      createTask: function (data) {
        var self = this;
        var now = new Date().toISOString();
        var newTask = {
          id: data.id || ('TSK-' + Math.floor(1000 + Math.random() * 9000)),
          title: data.title || 'Untitled Task',
          description: data.description || '',
          projectId: data.projectId || null,
          assigneeId: data.assigneeId || 'Unassigned',
          status: data.status || 'To Do',
          priority: data.priority || 'Medium',
          dueDate: data.dueDate || '',
          estimatedHours: parseFloat(data.estimatedHours || 0),
          tags: data.tags || [],
          dependencies: data.dependencies || [],
          recurrence: data.recurrence || 'None',
          reminder: data.reminder || 'None',
          attachmentsCount: 0,
          commentsCount: 0,
          timeline: [{ id: 'ACT-' + Date.now(), action: 'Task Created', details: 'Task initialized.', date: now, user: 'Shahim' }],
          subtasks: [],
          comments: [],
          attachments: [],
          createdAt: now,
          updatedAt: now
        };
        var fallbackFn = function() {
          var list = self._getStorage();
          list.unshift(newTask);
          self._saveStorage(list);
          if (newTask.assigneeId !== 'Unassigned' && window.VerdeServices.Notifications) {
            window.VerdeServices.Notifications.addNotification('Task Assigned', newTask.title + ' was assigned to ' + newTask.assigneeId);
          }
          return mockAsyncResponse(newTask);
        };

        if (window.verdeFirestore) {
          return window.VerdeFirebaseService.createDocument('tasks', newTask, newTask.id)
            .then(function() { return fallbackFn(); })
            .catch(function() { return fallbackFn(); });
        }
        return fallbackFn();
      },

      updateTask: function (id, data) {
        var self = this;
        var applyUpdate = function(proj) {
          var oldStatus = proj.status;
          var newStatus = data.status || oldStatus;
          
          if (newStatus === 'Completed' && oldStatus !== 'Completed') {
             // simplified block check for now
          }

          var statusChanged = newStatus !== oldStatus;
          var priorityChanged = data.priority && data.priority !== proj.priority;
          var oldAssignee = proj.assigneeId;
          
          for (var k in data) {
            if (data.hasOwnProperty(k)) proj[k] = data[k];
          }
          
          proj.timeline = proj.timeline || [];
          var now = new Date().toISOString();
          if (statusChanged) {
            proj.timeline.unshift({ id: 'ACT-' + Date.now(), action: 'Status Changed', details: 'Status changed to ' + newStatus, date: now, user: 'Shahim' });
          }
          if (priorityChanged) {
            proj.timeline.unshift({ id: 'ACT-' + Date.now() + 1, action: 'Priority Changed', details: 'Priority changed to ' + data.priority, date: now, user: 'Shahim' });
          }
          proj.updatedAt = now;
        };

        var fallbackFn = function() {
          return mockAsyncResponse(self._syncLocalUpdate(id, applyUpdate));
        };

        if (window.verdeFirestore) {
          return window.verdeFirestore.collection('tasks').doc(id).get().then(function(doc) {
            if (!doc.exists) return fallbackFn();
            var proj = doc.data();
            applyUpdate(proj);
            return window.VerdeFirebaseService.updateDocument('tasks', id, proj).then(function() {
              self._syncLocalUpdate(id, applyUpdate); return proj;
            });
          }).catch(function() { return fallbackFn(); });
        }
        return fallbackFn();
      },
    """

    content = re.sub(
        r'getTasks: function \(options\) \{.*?(?=addSubtask:)',
        tasks_repl,
        content,
        flags=re.DOTALL
    )

    with open('app/assets/js/services.js', 'w', encoding='utf-8') as f:
        f.write(content)

patch_file()
